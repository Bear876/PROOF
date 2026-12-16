import express from 'express';
import { handleInvestigate } from '../../lib/proofService';

const apiApp = express();
apiApp.use(express.json({ limit: '12mb' }));

apiApp.post(['/api/proof/investigate', '/'], handleInvestigate);
apiApp.all('*', (_req, res) => {
  res.status(405).json({ error: 'Method not allowed. Use POST.' });
});

export default apiApp;
