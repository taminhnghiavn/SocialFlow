// Vercel Serverless Function entry point for all /api/* routes.
// Reuses the Express application defined in ../server.ts without starting a listener.
import app from "../server";

export default app;
