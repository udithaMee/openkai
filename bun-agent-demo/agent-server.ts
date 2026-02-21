// Bun Agent Demo - TypeScript runs natively, no compilation needed!
import { serve } from "bun";

interface AgentRequest {
  task: string;
  context?: Record<string, unknown>;
}

interface AgentResponse {
  status: "success" | "error";
  result?: string;
  timestamp: string;
  runtime: string;
}

const startTime = performance.now();

serve({
  port: 3333,
  
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    
    // Health check endpoint
    if (url.pathname === "/health") {
      return Response.json({
        status: "healthy",
        runtime: "bun",
        version: Bun.version,
        uptime: `${((performance.now() - startTime) / 1000).toFixed(2)}s`
      });
    }
    
    // Agent task endpoint
    if (url.pathname === "/agent" && request.method === "POST") {
      const body = await request.json() as AgentRequest;
      
      const response: AgentResponse = {
        status: "success",
        result: `Processed task: "${body.task}" with Bun 🥟`,
        timestamp: new Date().toISOString(),
        runtime: `Bun ${Bun.version}`
      };
      
      return Response.json(response);
    }
    
    // Default response
    return Response.json({
      message: "🥟 Bun Agent Server",
      endpoints: {
        health: "GET /health",
        agent: "POST /agent { task: string, context?: object }"
      }
    });
  }
});

console.log(`🥟 Bun Agent Server running at http://localhost:3333`);
console.log(`   Startup time: ${performance.now().toFixed(2)}ms`);
