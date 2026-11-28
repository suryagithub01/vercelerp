import app from './app.js';
import { ensureDbReady } from './db.js';

const PORT = Number(process.env.PORT) || 4000;

ensureDbReady()
  .then(() => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`VERALICA ERP server running on http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Failed to start VERALICA ERP:', err);
    process.exit(1);
  });
