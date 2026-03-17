import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";

const authApi = import.meta.env.VITE_AUTH_API_URL || "http://localhost:4001";
const crmApi = import.meta.env.VITE_CRM_API_URL || "http://localhost:4002";
const notificationApi = import.meta.env.VITE_NOTIFICATION_API_URL || "http://localhost:4003";

const emptyLead = { name: "", email: "", company: "", source: "", status: "new", score: 50, estimatedValue: 0 };
const emptyContact = { fullName: "", email: "", phone: "", company: "" };
const emptyDeal = { title: "", value: "", stage: "qualification", closeDate: "", leadId: "" };
const emptyReminder = { title: "", message: "", recipientEmail: "", remindAt: "", leadId: "", contactId: "" };

function App() {
  const [mode, setMode] = useState("login");
  const [authForm, setAuthForm] = useState({
    name: "",
    email: "",
    password: "",
    role: "manager"
  });
  const [token, setToken] = useState(localStorage.getItem("crmToken") || "");
  const [user, setUser] = useState(JSON.parse(localStorage.getItem("crmUser") || "null"));
  const [dashboard, setDashboard] = useState(null);
  const [leads, setLeads] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [deals, setDeals] = useState([]);
  const [activities, setActivities] = useState([]);
  const [reminders, setReminders] = useState([]);
  const [leadForm, setLeadForm] = useState(emptyLead);
  const [contactForm, setContactForm] = useState(emptyContact);
  const [dealForm, setDealForm] = useState(emptyDeal);
  const [reminderForm, setReminderForm] = useState(emptyReminder);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const headers = token
    ? {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      }
    : { "Content-Type": "application/json" };

  async function loadData(currentToken = token) {
    if (!currentToken) return;
    setLoading(true);
    setError("");

    try {
      const authHeaders = {
        "Content-Type": "application/json",
        Authorization: `Bearer ${currentToken}`
      };

      const [meRes, dashboardRes, leadsRes, contactsRes, dealsRes, activitiesRes, remindersRes] = await Promise.all([
        fetch(`${authApi}/auth/me`, { headers: authHeaders }),
        fetch(`${crmApi}/dashboard/summary`, { headers: authHeaders }),
        fetch(`${crmApi}/leads`, { headers: authHeaders }),
        fetch(`${crmApi}/contacts`, { headers: authHeaders }),
        fetch(`${crmApi}/deals`, { headers: authHeaders }),
        fetch(`${crmApi}/activities`, { headers: authHeaders }),
        fetch(`${crmApi}/reminders`, { headers: authHeaders })
      ]);

      const [me, dashboardData, leadData, contactData, dealData, activityData, reminderData] = await Promise.all([
        meRes.json(),
        dashboardRes.json(),
        leadsRes.json(),
        contactsRes.json(),
        dealsRes.json(),
        activitiesRes.json(),
        remindersRes.json()
      ]);

      if (!meRes.ok) throw new Error(me.message || "Authentication failed");

      setUser(me);
      setDashboard(dashboardData);
      setLeads(leadData);
      setContacts(contactData);
      setDeals(dealData);
      setActivities(activityData);
      setReminders(reminderData);
      localStorage.setItem("crmUser", JSON.stringify(me));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  async function handleAuthSubmit(event) {
    event.preventDefault();
    setError("");

    const endpoint = mode === "login" ? "/auth/login" : "/auth/register";
    const body =
      mode === "login"
        ? { email: authForm.email, password: authForm.password }
        : authForm;

    const response = await fetch(`${authApi}${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });

    const data = await response.json();
    if (!response.ok) {
      setError(data.message || "Authentication failed");
      return;
    }

    localStorage.setItem("crmToken", data.token);
    localStorage.setItem("crmUser", JSON.stringify(data.user));
    setToken(data.token);
    setUser(data.user);
    setAuthForm({ name: "", email: "", password: "", role: "manager" });
    await loadData(data.token);
  }

  function logout() {
    localStorage.removeItem("crmToken");
    localStorage.removeItem("crmUser");
    setToken("");
    setUser(null);
    setDashboard(null);
    setLeads([]);
    setContacts([]);
    setDeals([]);
    setActivities([]);
    setReminders([]);
  }

  async function submitForm(endpoint, payload, reset) {
    const response = await fetch(`${crmApi}${endpoint}`, {
      method: "POST",
      headers,
      body: JSON.stringify(payload)
    });
    const data = await response.json();
    if (!response.ok) {
      setError(data.message || "Request failed");
      return;
    }
    reset();
    await loadData();
  }

  async function triggerReminderRun() {
    const response = await fetch(`${notificationApi}/notifications/reminders/process`, {
      method: "POST",
      headers,
      body: JSON.stringify({})
    });
    const data = await response.json();
    if (!response.ok) {
      setError(data.message || "Reminder processing failed");
      return;
    }
    await loadData();
  }

  if (!token) {
    return (
      <div className="auth-shell">
        <div className="auth-panel">
          <p className="eyebrow">Cloud CRM for modern sales teams</p>
          <h1>Track leads, close deals, and keep every follow-up on time.</h1>
          <p className="auth-copy">
            Role-based CRM with analytics, reminders, and AWS-ready services.
          </p>
        </div>

        <form className="auth-card" onSubmit={handleAuthSubmit}>
          <div className="auth-tabs">
            <button type="button" className={mode === "login" ? "active" : ""} onClick={() => setMode("login")}>
              Login
            </button>
            <button type="button" className={mode === "register" ? "active" : ""} onClick={() => setMode("register")}>
              Register
            </button>
          </div>

          {mode === "register" && (
            <label>
              Name
              <input value={authForm.name} onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })} required />
            </label>
          )}

          <label>
            Email
            <input type="email" value={authForm.email} onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })} required />
          </label>

          <label>
            Password
            <input type="password" value={authForm.password} onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })} required />
          </label>

          {mode === "register" && (
            <label>
              Role
              <select value={authForm.role} onChange={(e) => setAuthForm({ ...authForm, role: e.target.value })}>
                <option value="manager">Manager</option>
                <option value="sales_rep">Sales Representative</option>
              </select>
            </label>
          )}

          {error && <p className="error">{error}</p>}
          <button className="primary-button" type="submit">
            {mode === "login" ? "Access workspace" : "Create account"}
          </button>
        </form>
      </div>
    );
  }

  const kpis = dashboard?.kpis || {};
  const reminderPieData = [
    { name: "Pending", value: reminders.filter((item) => item.status === "pending").length },
    { name: "Sent", value: reminders.filter((item) => item.status === "sent").length }
  ];

  return (
    <div className="app-shell">
      <header className="hero">
        <div>
          <p className="eyebrow">Sales performance command center</p>
          <h1>Welcome back, {user?.name}</h1>
          <p className="hero-copy">
            Keep your pipeline healthy, follow up faster, and give managers instant visibility into team performance.
          </p>
        </div>
        <div className="hero-actions">
          <div className="user-badge">
            <span>{user?.role === "manager" ? "Manager" : "Sales Rep"}</span>
            <strong>{user?.email}</strong>
          </div>
          <button className="ghost-button" onClick={triggerReminderRun}>
            Process reminders
          </button>
          <button className="ghost-button" onClick={logout}>
            Logout
          </button>
        </div>
      </header>

      {error && <p className="error banner">{error}</p>}
      {loading && <p className="loading">Refreshing data...</p>}

      <section className="kpi-grid">
        <KpiCard label="Total leads" value={kpis.leads || 0} accent="sun" />
        <KpiCard label="Active deals" value={kpis.deals || 0} accent="ocean" />
        <KpiCard label="Closed pipeline" value={`$${Number(kpis.pipelineValue || 0).toLocaleString()}`} accent="leaf" />
        <KpiCard label="Lead potential" value={`$${Number(kpis.leadPotential || 0).toLocaleString()}`} accent="ember" />
        <KpiCard label="Activities" value={kpis.activities || 0} accent="ocean" />
        <KpiCard label="Conversion rate" value={`${kpis.conversionRate || 0}%`} accent="leaf" />
      </section>

      <section className="dashboard-grid">
        <Panel title="Pipeline stages">
          <div className="chart-box">
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={dashboard?.pipeline || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                <XAxis dataKey="stage" stroke="#93a4b6" />
                <YAxis stroke="#93a4b6" />
                <Tooltip />
                <Bar dataKey="total" fill="#ff8a3d" radius={[10, 10, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Reminder health">
          <div className="chart-box">
            <ResponsiveContainer width="100%" height={250}>
              <PieChart>
                <Pie data={reminderPieData} dataKey="value" nameKey="name" innerRadius={55} outerRadius={88} fill="#0ea5e9" />
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Recent activity">
          <div className="list-block">
            {dashboard?.recentActivities?.map((activity) => (
              <article key={activity.id} className="activity-item">
                <strong>{activity.description}</strong>
                <span>{activity.user_name || "System"}</span>
              </article>
            ))}
          </div>
        </Panel>
      </section>

      <section className="workspace-grid">
        <Panel title="New lead">
          <FormGrid>
            <input placeholder="Lead name" value={leadForm.name} onChange={(e) => setLeadForm({ ...leadForm, name: e.target.value })} />
            <input placeholder="Email" value={leadForm.email} onChange={(e) => setLeadForm({ ...leadForm, email: e.target.value })} />
            <input placeholder="Company" value={leadForm.company} onChange={(e) => setLeadForm({ ...leadForm, company: e.target.value })} />
            <input placeholder="Source" value={leadForm.source} onChange={(e) => setLeadForm({ ...leadForm, source: e.target.value })} />
            <select value={leadForm.status} onChange={(e) => setLeadForm({ ...leadForm, status: e.target.value })}>
              <option value="new">New</option>
              <option value="qualified">Qualified</option>
              <option value="proposal">Proposal</option>
              <option value="won">Won</option>
              <option value="lost">Lost</option>
            </select>
            <input type="number" placeholder="Estimated value" value={leadForm.estimatedValue} onChange={(e) => setLeadForm({ ...leadForm, estimatedValue: Number(e.target.value) })} />
          </FormGrid>
          <button className="primary-button" onClick={() => submitForm("/leads", leadForm, () => setLeadForm(emptyLead))}>
            Add lead
          </button>
        </Panel>

        <Panel title="New contact">
          <FormGrid>
            <input placeholder="Full name" value={contactForm.fullName} onChange={(e) => setContactForm({ ...contactForm, fullName: e.target.value })} />
            <input placeholder="Email" value={contactForm.email} onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })} />
            <input placeholder="Phone" value={contactForm.phone} onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value })} />
            <input placeholder="Company" value={contactForm.company} onChange={(e) => setContactForm({ ...contactForm, company: e.target.value })} />
          </FormGrid>
          <button className="primary-button" onClick={() => submitForm("/contacts", contactForm, () => setContactForm(emptyContact))}>
            Save contact
          </button>
        </Panel>

        <Panel title="New deal">
          <FormGrid>
            <input placeholder="Deal title" value={dealForm.title} onChange={(e) => setDealForm({ ...dealForm, title: e.target.value })} />
            <input type="number" placeholder="Value" value={dealForm.value} onChange={(e) => setDealForm({ ...dealForm, value: Number(e.target.value) })} />
            <select value={dealForm.stage} onChange={(e) => setDealForm({ ...dealForm, stage: e.target.value })}>
              <option value="qualification">Qualification</option>
              <option value="proposal">Proposal</option>
              <option value="negotiation">Negotiation</option>
              <option value="closed_won">Closed Won</option>
            </select>
            <select value={dealForm.leadId} onChange={(e) => setDealForm({ ...dealForm, leadId: e.target.value })}>
              <option value="">No linked lead</option>
              {leads.map((lead) => (
                <option key={lead.id} value={lead.id}>
                  {lead.name}
                </option>
              ))}
            </select>
            <input type="date" value={dealForm.closeDate} onChange={(e) => setDealForm({ ...dealForm, closeDate: e.target.value })} />
          </FormGrid>
          <button className="primary-button" onClick={() => submitForm("/deals", dealForm, () => setDealForm(emptyDeal))}>
            Create deal
          </button>
        </Panel>

        <Panel title="Schedule reminder">
          <FormGrid>
            <input placeholder="Reminder title" value={reminderForm.title} onChange={(e) => setReminderForm({ ...reminderForm, title: e.target.value })} />
            <input placeholder="Recipient email" value={reminderForm.recipientEmail} onChange={(e) => setReminderForm({ ...reminderForm, recipientEmail: e.target.value })} />
            <textarea placeholder="Message" value={reminderForm.message} onChange={(e) => setReminderForm({ ...reminderForm, message: e.target.value })} />
            <input type="datetime-local" value={reminderForm.remindAt} onChange={(e) => setReminderForm({ ...reminderForm, remindAt: e.target.value })} />
          </FormGrid>
          <button className="primary-button" onClick={() => submitForm("/reminders", reminderForm, () => setReminderForm(emptyReminder))}>
            Schedule reminder
          </button>
        </Panel>
      </section>

      <section className="tables-grid">
        <DataTable title="Leads" columns={["Name", "Company", "Status", "Value"]} rows={leads.map((item) => [item.name, item.company, item.status, `$${Number(item.estimated_value).toLocaleString()}`])} />
        <DataTable title="Contacts" columns={["Name", "Company", "Email", "Phone"]} rows={contacts.map((item) => [item.full_name, item.company, item.email, item.phone])} />
        <DataTable title="Deals" columns={["Title", "Stage", "Value", "Close date"]} rows={deals.map((item) => [item.title, item.stage, `$${Number(item.value).toLocaleString()}`, item.close_date || "-"])} />
        <DataTable title="Reminders" columns={["Title", "Recipient", "When", "Status"]} rows={reminders.map((item) => [item.title, item.recipient_email, new Date(item.remind_at).toLocaleString(), item.status])} />
      </section>

      <section className="wide-panel">
        <Panel title="Activity log">
          <div className="activity-feed">
            {activities.map((item) => (
              <article key={item.id} className="feed-card">
                <span className="feed-type">{item.type.replaceAll("_", " ")}</span>
                <h4>{item.description}</h4>
                <p>
                  {item.user_name || "System"} • {new Date(item.created_at).toLocaleString()}
                </p>
              </article>
            ))}
          </div>
        </Panel>
      </section>
    </div>
  );
}

function KpiCard({ label, value, accent }) {
  return (
    <article className={`kpi-card ${accent}`}>
      <span>{label}</span>
      <strong>{value}</strong>
    </article>
  );
}

function Panel({ title, children }) {
  return (
    <section className="panel">
      <div className="panel-header">
        <h3>{title}</h3>
      </div>
      {children}
    </section>
  );
}

function FormGrid({ children }) {
  return <div className="form-grid">{children}</div>;
}

function DataTable({ title, columns, rows }) {
  return (
    <Panel title={title}>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column}>{column}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length ? (
              rows.map((row, index) => (
                <tr key={`${title}-${index}`}>
                  {row.map((cell) => (
                    <td key={`${title}-${index}-${cell}`}>{cell || "-"}</td>
                  ))}
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={columns.length}>No data yet</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

export default App;

