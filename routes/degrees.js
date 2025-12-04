import express from "express";
const router = express.Router();

router.get("/campuses", async (req, res) => {
  const pool = req.app.get("db");
  try {
    const result = await pool.query(
      `SELECT campus_id, campus_name FROM campus WHERE is_active = true ORDER BY campus_name`
    );
    res.json({ ok: true, campuses: result.rows });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

router.get("/campuses/:id/degree-levels", async (req, res) => {
  const pool = req.app.get("db");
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

router.get("/campuses/:id/degrees", async (req, res) => {
  const pool = req.app.get("db");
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

export default router;