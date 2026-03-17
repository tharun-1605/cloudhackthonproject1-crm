require("dotenv").config();

const express = require("express");
const cors = require("cors");
const jwt = require("jsonwebtoken");
const pool = require("./db");

const app = express();
const port = process.env.PORT || 4002;
const jwtSecret = process.env.JWT_SECRET || "change-this-secret";

app.use(cors());
app.use(express.json());

function authMiddleware(req, res, next) {
  const header = req.headers.authorization;
  if (!header) {
    return res.status(401).json({ message: "Missing authorization header" });
  }

  try {
    req.user = jwt.verify(header.replace("Bearer ", ""), jwtSecret);
    return next();
  } catch (error) {
    return res.status(401).json({ message: "Invalid token" });
  }
}

async function createActivity({ type, description, entityType, entityId, userId, dueAt = null }) {
  await pool.query(
    "INSERT INTO activities (type, description, entity_type, entity_id, user_id, due_at) VALUES ($1, $2, $3, $4, $5, $6)",
    [type, description, entityType, entityId, userId, dueAt]
  );
}

app.get("/health", async (_req, res) => {
  await pool.query("SELECT 1");
  res.json({ status: "ok", service: "crm-service" });
});

app.get("/dashboard/summary", authMiddleware, async (req, res) => {
  try {
    const ownerFilter = req.user.role === "manager" ? "" : "WHERE owner_id = $1";
    const ownerParams = req.user.role === "manager" ? [] : [req.user.id];

    const [leads, deals, activities, reminders, pipeline] = await Promise.all([
      pool.query(
        `SELECT COUNT(*)::int AS total, COALESCE(SUM(estimated_value), 0)::float AS pipeline_value
         FROM leads ${ownerFilter}`,
        ownerParams
      ),
      pool.query(
        `SELECT COUNT(*)::int AS total, COALESCE(SUM(value), 0)::float AS revenue
         FROM deals ${ownerFilter}`,
        ownerParams
      ),
      pool.query(
        `SELECT COUNT(*)::int AS total
         FROM activities ${req.user.role === "manager" ? "" : "WHERE user_id = $1"}`,
        ownerParams
      ),
      pool.query(
        `SELECT COUNT(*)::int AS overdue
         FROM reminders
         WHERE status = 'pending' AND remind_at < NOW()
         ${req.user.role === "manager" ? "" : "AND user_id = $1"}`,
        ownerParams
      ),
      pool.query(
        `SELECT stage, COUNT(*)::int AS total
         FROM deals ${ownerFilter}
         GROUP BY stage
         ORDER BY total DESC`,
        ownerParams
      )
    ]);

    const conversion = Number(leads.rows[0].total)
      ? Math.round((Number(deals.rows[0].total) / Number(leads.rows[0].total)) * 100)
      : 0;

    const recentActivities = await pool.query(
      `SELECT a.*, u.name AS user_name
       FROM activities a
       LEFT JOIN users u ON u.id = a.user_id
       ${req.user.role === "manager" ? "" : "WHERE a.user_id = $1"}
       ORDER BY a.created_at DESC
       LIMIT 8`,
      ownerParams
    );

    res.json({
      kpis: {
        leads: leads.rows[0].total,
        deals: deals.rows[0].total,
        pipelineValue: deals.rows[0].revenue,
        leadPotential: leads.rows[0].pipeline_value,
        activities: activities.rows[0].total,
        overdueReminders: reminders.rows[0].overdue,
        conversionRate: conversion
      },
      pipeline: pipeline.rows,
      recentActivities: recentActivities.rows
    });
  } catch (error) {
    res.status(500).json({ message: "Failed to load dashboard", error: error.message });
  }
});

app.get("/leads", authMiddleware, async (req, res) => {
  const result = await pool.query(
    `SELECT l.*, u.name AS owner_name
     FROM leads l
     LEFT JOIN users u ON u.id = l.owner_id
     ${req.user.role === "manager" ? "" : "WHERE l.owner_id = $1"}
     ORDER BY l.updated_at DESC`,
    req.user.role === "manager" ? [] : [req.user.id]
  );
  res.json(result.rows);
});

app.post("/leads", authMiddleware, async (req, res) => {
  const { name, email, company, source, status = "new", score = 50, estimatedValue = 0 } = req.body;

  if (!name) {
    return res.status(400).json({ message: "Lead name is required" });
  }

  try {
    const result = await pool.query(
      `INSERT INTO leads (name, email, company, source, status, score, estimated_value, owner_id, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
       RETURNING *`,
      [name, email, company, source, status, score, estimatedValue, req.user.id]
    );

    await createActivity({
      type: "lead_created",
      description: `Lead ${name} added`,
      entityType: "lead",
      entityId: result.rows[0].id,
      userId: req.user.id
    });

    res.status(201).json(result.rows[0]);
  } catch (error) {
    res.status(500).json({ message: "Failed to create lead", error: error.message });
  }
});

app.patch("/leads/:id", authMiddleware, async (req, res) => {
  const { status, score, estimatedValue } = req.body;
  const ownerGate = req.user.role === "manager" ? "" : "AND owner_id = $5";
  const params = req.user.role === "manager"
    ? [status, score, estimatedValue, req.params.id]
    : [status, score, estimatedValue, req.params.id, req.user.id];

  try {
    const result = await pool.query(
      `UPDATE leads
       SET status = COALESCE($1, status),
           score = COALESCE($2, score),
           estimated_value = COALESCE($3, estimated_value),
           updated_at = NOW()
       WHERE id = $4
       ${ownerGate}
       RETURNING *`,
      params
    );

    if (!result.rows[0]) {
      return res.status(404).json({ message: "Lead not found" });
    }

    await createActivity({
      type: "lead_updated",
      description: `Lead ${result.rows[0].name} updated`,
      entityType: "lead",
      entityId: result.rows[0].id,
      userId: req.user.id
    });

    return res.json(result.rows[0]);
  } catch (error) {
    return res.status(500).json({ message: "Failed to update lead", error: error.message });
  }
});

app.get("/contacts", authMiddleware, async (req, res) => {
  const result = await pool.query(
    `SELECT c.*, u.name AS owner_name
     FROM contacts c
     LEFT JOIN users u ON u.id = c.owner_id
     ${req.user.role === "manager" ? "" : "WHERE c.owner_id = $1"}
     ORDER BY c.created_at DESC`,
    req.user.role === "manager" ? [] : [req.user.id]
  );
  res.json(result.rows);
});

app.post("/contacts", authMiddleware, async (req, res) => {
  const { fullName, email, phone, company } = req.body;

  if (!fullName) {
    return res.status(400).json({ message: "Contact full name is required" });
  }

  try {
    const result = await pool.query(
      `INSERT INTO contacts (full_name, email, phone, company, owner_id)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [fullName, email, phone, company, req.user.id]
    );

    await createActivity({
      type: "contact_created",
      description: `Contact ${fullName} created`,
      entityType: "contact",
      entityId: result.rows[0].id,
      userId: req.user.id
    });

    res.status(201).json(result.rows[0]);
  } catch (error) {
    res.status(500).json({ message: "Failed to create contact", error: error.message });
  }
});

app.get("/deals", authMiddleware, async (req, res) => {
  const result = await pool.query(
    `SELECT d.*, l.name AS lead_name, u.name AS owner_name
     FROM deals d
     LEFT JOIN leads l ON l.id = d.lead_id
     LEFT JOIN users u ON u.id = d.owner_id
     ${req.user.role === "manager" ? "" : "WHERE d.owner_id = $1"}
     ORDER BY d.updated_at DESC`,
    req.user.role === "manager" ? [] : [req.user.id]
  );
  res.json(result.rows);
});

app.post("/deals", authMiddleware, async (req, res) => {
  const { title, value, stage = "qualification", closeDate, leadId = null } = req.body;

  if (!title) {
    return res.status(400).json({ message: "Deal title is required" });
  }

  try {
    const result = await pool.query(
      `INSERT INTO deals (title, value, stage, close_date, lead_id, owner_id, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, NOW())
       RETURNING *`,
      [title, value, stage, closeDate, leadId || null, req.user.id]
    );

    await createActivity({
      type: "deal_created",
      description: `Deal ${title} created`,
      entityType: "deal",
      entityId: result.rows[0].id,
      userId: req.user.id
    });

    res.status(201).json(result.rows[0]);
  } catch (error) {
    res.status(500).json({ message: "Failed to create deal", error: error.message });
  }
});

app.patch("/deals/:id", authMiddleware, async (req, res) => {
  const { stage, value, closeDate } = req.body;
  const ownerGate = req.user.role === "manager" ? "" : "AND owner_id = $5";
  const params = req.user.role === "manager"
    ? [stage, value, closeDate, req.params.id]
    : [stage, value, closeDate, req.params.id, req.user.id];

  try {
    const result = await pool.query(
      `UPDATE deals
       SET stage = COALESCE($1, stage),
           value = COALESCE($2, value),
           close_date = COALESCE($3, close_date),
           updated_at = NOW()
       WHERE id = $4
       ${ownerGate}
       RETURNING *`,
      params
    );

    if (!result.rows[0]) {
      return res.status(404).json({ message: "Deal not found" });
    }

    await createActivity({
      type: "deal_updated",
      description: `Deal ${result.rows[0].title} moved to ${result.rows[0].stage}`,
      entityType: "deal",
      entityId: result.rows[0].id,
      userId: req.user.id
    });

    return res.json(result.rows[0]);
  } catch (error) {
    return res.status(500).json({ message: "Failed to update deal", error: error.message });
  }
});

app.get("/activities", authMiddleware, async (req, res) => {
  const result = await pool.query(
    `SELECT a.*, u.name AS user_name
     FROM activities a
     LEFT JOIN users u ON u.id = a.user_id
     ${req.user.role === "manager" ? "" : "WHERE a.user_id = $1"}
     ORDER BY a.created_at DESC
     LIMIT 50`,
    req.user.role === "manager" ? [] : [req.user.id]
  );
  res.json(result.rows);
});

app.post("/activities", authMiddleware, async (req, res) => {
  const { type, description, entityType, entityId = null, dueAt = null } = req.body;

  if (!type || !description || !entityType) {
    return res.status(400).json({ message: "type, description and entityType are required" });
  }

  try {
    const result = await pool.query(
      `INSERT INTO activities (type, description, entity_type, entity_id, user_id, due_at)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [type, description, entityType, entityId, req.user.id, dueAt]
    );
    res.status(201).json(result.rows[0]);
  } catch (error) {
    res.status(500).json({ message: "Failed to create activity", error: error.message });
  }
});

app.get("/reminders", authMiddleware, async (req, res) => {
  const result = await pool.query(
    `SELECT *
     FROM reminders
     ${req.user.role === "manager" ? "" : "WHERE user_id = $1"}
     ORDER BY remind_at ASC`,
    req.user.role === "manager" ? [] : [req.user.id]
  );
  res.json(result.rows);
});

app.post("/reminders", authMiddleware, async (req, res) => {
  const { title, message, recipientEmail, remindAt, leadId = null, contactId = null } = req.body;

  if (!title || !message || !recipientEmail || !remindAt) {
    return res.status(400).json({ message: "title, message, recipientEmail and remindAt are required" });
  }

  try {
    const result = await pool.query(
      `INSERT INTO reminders (title, message, recipient_email, user_id, lead_id, contact_id, remind_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [title, message, recipientEmail, req.user.id, leadId || null, contactId || null, remindAt]
    );

    await createActivity({
      type: "reminder_scheduled",
      description: `Reminder ${title} scheduled`,
      entityType: "reminder",
      entityId: result.rows[0].id,
      userId: req.user.id,
      dueAt: remindAt
    });

    res.status(201).json(result.rows[0]);
  } catch (error) {
    res.status(500).json({ message: "Failed to create reminder", error: error.message });
  }
});

app.listen(port, () => {
  console.log(`crm-service listening on ${port}`);
});
