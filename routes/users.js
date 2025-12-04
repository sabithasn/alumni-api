import express from "express";
const router = express.Router();

// Auth login stays here (or move to users.js if you prefer)
router.post("/login", async (req, res) => {
  const pool = req.app.get("db");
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
      await pool.query(
        `UPDATE alumni_identity SET status = 'verified' WHERE alumni_id = $1`,
        [result.rows[0].alumni_id]
      );
      return res.json({ ok: true, status: "verified", user: result.rows[0] });
    }

    return res.json({ ok: true, status: "new" });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// Register User
router.post("/register", async (req, res) => {
  const pool = req.app.get("db");
  const {
    email, full_name, dob,
    campus_id, degree_level, degree_id,
    roll_number, graduation_year
  } = req.body;

  if (!email || !full_name || !dob || !campus_id || !degree_level || !degree_id || !graduation_year) {
    return res.status(400).json({ ok: false, error: "Missing required fields" });
  }

  try {
    const identity = await pool.query(
      `INSERT INTO alumni_identity (alumni_id, full_name, dob, email, status, profile_visibility)
       VALUES (gen_random_uuid(), $1, $2, $3, 'verified', 'public')
       RETURNING alumni_id`,
      [full_name, dob, email]
    );
    const alumniId = identity.rows[0].alumni_id;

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

router.put("/degree", async (req, res) => {
  const pool = req.app.get("db");
  const { alumni_id, campus_id, degree_level, degree_id, roll_number, graduation_year } = req.body;

  if (!alumni_id || !campus_id || !degree_level || !degree_id || !graduation_year) {
    return res.status(400).json({ ok: false, error: "Missing required fields" });
  }

  try {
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
    if (err.code === "23505") { // Postgres unique violation
      return res.status(409).json({ ok: false, error: "Degree already exists for this alumni" });
    }
   res.status(500).json({ ok: false, error: err.message });
  }
});

export default router;