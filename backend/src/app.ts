import express, { Request, Response } from 'express';
import { loadBackendEnv } from './config/dataPaths.ts';
import agentRouter from './modules/agent/agent.route.ts';
import googleRouter from './modules/google/google.route.ts';
import serviceRouter from "./modules/services/service.route.ts"
import cors from "cors"
loadBackendEnv();

const app = express();


const corsOptions = {
  origin: true, // Allow Electron file://, null, and localhost dev origins
  methods: ['GET', 'POST', 'PUT', 'DELETE'], // Allowed HTTP methods
  allowedHeaders: ['Content-Type', 'Authorization'], // Allowed request headers
  credentials: true // Required if sending cookies or authorization headers
};


app.use(cors(corsOptions));
// Middleware to parse JSON bodies (allow base64 voice payloads)
app.use(express.json({ limit: '15mb' }));

app.get('/', (req: Request, res: Response) => {
  res.json({ message: 'Express + TypeScript Server is running' });
});

app.use('/api/agent', agentRouter);
app.use('/api/google', googleRouter);
app.use('/api/service' , serviceRouter) ;

export default app 