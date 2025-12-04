import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import pkg from "pg";

import usersRouter from "./routes/users.js";
import degreesRouter from "./routes/degrees.js";

dotenv.config();
const { Pool } = pkg;

const app = express();
const PORT = process.env.PORT || 3000;
const HOST = process.env.NODE_ENV === "production" ? "0.0.0.0" : "localhost";

app.use(cors({ origin: "*" }));
app.use(express.json());

// Database pool
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

// Attach pool to app so routers can use it
app.set("db", pool);

// Mount routers
app.use("/api/users", usersRouter);
app.use("/api", degreesRouter); // campuses + degree endpoints



app.listen(PORT, HOST, () => {
  console.log(`Server running on http://${HOST}:${PORT}`);
});

/*import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import pkg from "pg";

dotenv.config();
const { Pool } = pkg;

const app = express();
const PORT = process.env.PORT || 3000;
const HOST = process.env.NODE_ENV === "production" ? "0.0.0.0" : "localhost";
app.use(cors({ origin: "*" }));
app.use(express.json());

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});
// -------------------- LOGIN --------------------
app.post("/api/auth/login", async (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ ok: false, error: "Email required" });

  try {
    const result = await pool.query(
      `SELECT ai.alumni_id, ai.full_name, ai.email, ai.dob,
              ad.degree_record_id, ad.campus_id, ad.degree_level, ad.degree_name, ad.graduation_year
       FROM alumni_identity ai
       LEFT JOIN alumni_degrees ad ON ai.alumni_id = ad.alumni_id
       WHERE ai.email = $1`,
      [email]
    );

    if (result.rows.length > 0) {
      // Mark verified (using status/profile_visibility fields)
      await pool.query(
        `UPDATE alumni_identity SET status = 'verified' WHERE alumni_id = $1`,
        [result.rows[0].alumni_id]
      );

      return res.json({
        ok: true,
        status: "verified",
        user: result.rows[0],
      });
    }

    return res.json({ ok: true, status: "new" });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// -------------------- REGISTRATION --------------------
app.post("/api/users/register", async (req, res) => {
  const {
    email,
    full_name,
    dob,
    campus_id,
    degree_level,
    degree_id,
    roll_number,
    graduation_year,
  } = req.body;

  if (!email || !full_name || !dob || !campus_id || !degree_level || !degree_id || !graduation_year) {
    return res.status(400).json({ ok: false, error: "Missing required fields" });
  }

  try {
    // Insert identity
    const identity = await pool.query(
      `INSERT INTO alumni_identity (alumni_id, full_name, dob, email, status, profile_visibility)
       VALUES (gen_random_uuid(), $1, $2, $3, 'verified', 'public')
       RETURNING alumni_id`,
      [full_name, dob, email]
    );

    const alumniId = identity.rows[0].alumni_id;

    // Insert degree record with department + school resolved via department_id prefix
    await pool.query(
      `INSERT INTO alumni_degrees (
         degree_record_id, alumni_id, roll_number, graduation_year,
         degree_id, degree_name, campus_id, degree_level,
         department_name, school
       )
       SELECT gen_random_uuid(), $1, $2, $3,
              dc.degree_id, dc.degree_name, dc.campus_id, dc.level,
              d.department_name,
              s.school_name
       FROM degree_catalog dc
       LEFT JOIN department d ON dc.department_id = d.department_id
       LEFT JOIN school s ON s.school_id = LEFT(dc.department_id, 5)
       WHERE dc.degree_id = $4 AND dc.campus_id = $5 AND dc.level = $6`,
      [alumniId, roll_number || null, graduation_year, degree_id, campus_id, degree_level]
    );

    return res.status(201).json({ ok: true, status: "registered", alumni_id: alumniId });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// -------------------- PREFETCH ENDPOINTS --------------------
app.get("/api/campuses", async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT campus_id, campus_name FROM campus WHERE is_active = true ORDER BY campus_name`
    );
    res.json({ ok: true, campuses: result.rows });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.get("/api/campuses/:id/degree-levels", async (req, res) => {
  const { id } = req.params;
  try {
    const result = await pool.query(
      `SELECT DISTINCT level FROM degree_catalog WHERE campus_id = $1 AND is_active = true ORDER BY level`,
      [id]
    );
    res.json({ ok: true, degree_levels: result.rows.map(r => r.level) });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.get("/api/campuses/:id/degrees", async (req, res) => {
  const { id } = req.params;
  const { level } = req.query;
  try {
    const result = await pool.query(
      `SELECT degree_id, degree_name FROM degree_catalog
       WHERE campus_id = $1 AND level = $2 AND is_active = true ORDER BY degree_name`,
      [id, level]
    );
    res.json({ ok: true, degrees: result.rows });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});


// Add or update a degree for an existing alumni
app.put("/api/users/degree", async (req, res) => {
  const {
    alumni_id,
    campus_id,
    degree_level,
    degree_id,
    roll_number,
    graduation_year,
  } = req.body;

  if (!alumni_id || !campus_id || !degree_level || !degree_id || !graduation_year) {
    return res.status(400).json({ ok: false, error: "Missing required fields" });
  }

  try {
    // Insert new degree record with department + school resolved
    await pool.query(
      `INSERT INTO alumni_degrees (
         degree_record_id, alumni_id, roll_number, graduation_year,
         degree_id, degree_name, campus_id, degree_level,
         department_name, school
       )
       SELECT gen_random_uuid(), $1, $2, $3,
              dc.degree_id, dc.degree_name, dc.campus_id, dc.level,
              d.department_name,
              s.school_name
       FROM degree_catalog dc
       LEFT JOIN department d ON dc.department_id = d.department_id
       LEFT JOIN school s ON s.school_id = LEFT(dc.department_id, 5)
       WHERE dc.degree_id = $4 AND dc.campus_id = $5 AND dc.level = $6`,
      [alumni_id, roll_number || null, graduation_year, degree_id, campus_id, degree_level]
    );

    return res.status(200).json({ ok: true, status: "degree_added", alumni_id });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});


app.listen(PORT, HOST, () => {
  console.log(`Server running on http://${HOST}:${PORT}`);
});


/*
app.get("/health", async (req, res) => {
  try {
    const r = await pool.query("SELECT NOW()");
    res.json({ ok: true, now: r.rows[0].now });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

app.get('/test-db', async (req, res) => {
  try {
    const result = await pool.query('SELECT NOW()');
    res.json({ db_time: result.rows[0].now });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
*/