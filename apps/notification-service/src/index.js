require("dotenv").config();

const express = require("express");
const cors = require("cors");
const cron = require("node-cron");
const jwt = require("jsonwebtoken");
const pool = require("./db");
const { sendEmail } = require("./mailer");

const app = express();
const port = process.env.PORT || 4003;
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

async function processPendingReminders() {
  const reminders = await pool.query(
    `SELECT r.*, u.name AS user_name
     FROM reminders r
     LEFT JOIN users u ON u.id = r.user_id
     WHERE r.status = 'pending' AND r.remind_at <= NOW()
     ORDER BY r.remind_at ASC
     LIMIT 20`
  );

  for (const reminder of reminders.rows) {
    await sendEmail({
      to: reminder.recipient_email,
      subject: `[CRM Reminder] ${reminder.title}`,
      message: `${reminder.message}\n\nOwner: ${reminder.user_name || "CRM user"}`
    });

    await pool.query(
      "UPDATE reminders SET status = 'sent', sent_at = NOW() WHERE id = $1",
      [reminder.id]
    );

    await pool.query(
      `INSERT INTO activities (type, description, entity_type, entity_id, user_id, completed)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        "reminder_sent",
        `Reminder ${reminder.title} sent to ${reminder.recipient_email}`,
        "reminder",
        reminder.id,
        reminder.user_id,
        true
      ]
    );
  }

  return reminders.rows.length;
}

app.get("/health", async (_req, res) => {
  await pool.query("SELECT 1");
  res.json({ status: "ok", service: "notification-service" });
});

app.post("/notifications/reminders/process", authMiddleware, async (req, res) => {
  if (!["manager", "sales_rep"].includes(req.user.role)) {
    return res.status(403).json({ message: "Forbidden" });
  }

  try {
    const processed = await processPendingReminders();
    res.json({ processed });
  } catch (error) {
    res.status(500).json({ message: "Reminder processing failed", error: error.message });
  }
});

cron.schedule("* * * * *", async () => {
  try {
    const processed = await processPendingReminders();
    if (processed) {
      console.log(`Processed ${processed} reminders`);
    }
  } catch (error) {
    console.error("Cron reminder processing failed", error.message);
  }
});

app.listen(port, () => {
  console.log(`notification-service listening on ${port}`);
});

