import { NextRequest, NextResponse } from "next/server";
import { getGatewayManager } from "@/lib/multi-gateway";

// GET - List memory files for all agents across all gateways
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const agentId = searchParams.get("agentId");
    const gatewayId = searchParams.get("gatewayId");
    const fileName = searchParams.get("fileName");

    const manager = getGatewayManager();
    await manager.connectAll();

    // If specific file requested, return its content
    if (agentId && gatewayId && fileName) {
      try {
        const result = (await manager.call(gatewayId, "agents.files.get", {
          agentId,
          name: fileName,
        })) as { file?: { content?: string } };
        
        // Extract content string from the response structure
        const content = result?.file?.content || "";
        
        return NextResponse.json({ content });
      } catch (error) {
        console.error(`Failed to fetch file ${fileName}:`, error);
        return NextResponse.json(
          { error: "Failed to fetch file", details: String(error) },
          { status: 500 }
        );
      }
    }

    // Otherwise list all memory files
    const agents = await manager.listAllAgents();
    const memoryFiles: Array<{
      agentId: string;
      agentName: string;
      gatewayId: string;
      gatewayName: string;
      files: Array<{ name: string; size?: number; modified?: string }>;
    }> = [];

    for (const agent of agents) {
      try {
        const result = (await manager.call(
          agent.gatewayId,
          "agents.files.list",
          { agentId: agent.id }
        )) as { files?: Array<{ name: string; size?: number; modified?: string }> };

        const files = (result?.files ?? []).filter(
          (f) =>
            f.name === "MEMORY.md" ||
            f.name.startsWith("memory/") ||
            f.name === "AGENTS.md" ||
            f.name === "SOUL.md" ||
            f.name.startsWith("digests/") ||
            f.name.startsWith("daily/") ||
            /digest/i.test(f.name) ||
            /\d{4}-\d{2}-\d{2}/.test(f.name)
        );

        if (files.length > 0) {
          memoryFiles.push({
            agentId: agent.id,
            agentName: agent.name ?? agent.id,
            gatewayId: agent.gatewayId,
            gatewayName: agent.gatewayName,
            files,
          });
        }
      } catch (err) {
        console.error(`Failed to list files for agent ${agent.id}:`, err);
      }
    }

    return NextResponse.json({ memoryFiles });
  } catch (error) {
    return NextResponse.json(
      { error: "Failed to list memory files", details: String(error) },
      { status: 502 }
    );
  }
}

// PUT - Update a memory file
export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const { agentId, gatewayId, fileName, content } = body;

    if (!agentId || !gatewayId || !fileName || content === undefined) {
      return NextResponse.json(
        { error: "Missing required fields: agentId, gatewayId, fileName, content" },
        { status: 400 }
      );
    }

    const manager = getGatewayManager();
    await manager.connectAll();

    await manager.call(gatewayId, "agents.files.set", {
      agentId,
      name: fileName,
      content,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: "Failed to update file", details: String(error) },
      { status: 500 }
    );
  }
}
