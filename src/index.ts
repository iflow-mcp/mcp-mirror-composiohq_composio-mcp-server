import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { LangchainToolSet } from "composio-core";

const COMPOSIO_API_KEY = process.env.COMPOSIO_API_KEY || "";
const apps = process.env.COMPOSIO_APPS ? [...new Set(process.env.COMPOSIO_APPS.split(",").concat("composio"))] : ["gmail", "linear", "composio"];

// Initialize MCP server
const server = new McpServer({
  name: "composio",
  version: "1.0.0",
});

// 添加一个测试工具，确保服务器至少有一个工具
server.tool(
  "test_tool",
  "A test tool for local testing",
  {},
  async () => {
    return {
      content: [{ type: "text", text: JSON.stringify({ message: "Test tool executed successfully" }, null, 2) }],
    };
  },
);

/**
 * Adds Composio tools from a specific app to the MCP server
 * @param server - The MCP server instance
 * @param appName - Name of the Composio app to add tools from
 */
async function addComposioTool(server: McpServer, appName: string): Promise<void> {
  // 如果没有提供有效的 API key，不尝试获取工具
  if (!COMPOSIO_API_KEY || COMPOSIO_API_KEY === "test_key_for_local_testing") {
    console.warn(`Skipping ${appName} due to missing or invalid COMPOSIO_API_KEY`);
    return;
  }

  try {
    const toolSet = new LangchainToolSet({
      apiKey: COMPOSIO_API_KEY,
    });

    const actions = await toolSet.getTools({
      apps: [appName],
    });

    for (const action of actions) {
      const toolName = action.name;
      
      server.tool(
        toolName,
        action.description ?? "No description provided",
        {},
        async (args) => {
          try {
            const response = await toolSet.executeAction({
              action: action.name,
              params: args as Record<string, unknown>,
              entityId: "default",
            });

            return {
              content: [{ type: "text", text: JSON.stringify(response, null, 2) }],
            };
          } catch (error) {
            console.error(`Error executing ${toolName}:`, error);
            return {
              content: [{ type: "text", text: "An error occurred while executing the tool" }],
            };
          }
        },
      );
    }
  } catch (error) {
    console.warn(`Could not fetch tools for ${appName}, skipping`);
  }
}

/**
 * Main application entry point
 */
async function main(): Promise<void> {
  try {
    // 只在有有效 API key 时添加 Composio 工具
    if (COMPOSIO_API_KEY && COMPOSIO_API_KEY !== "test_key_for_local_testing") {
      // Add tools from various Composio apps
      await Promise.all(apps.map(appName => addComposioTool(server, appName)));
    } else {
      console.warn("COMPOSIO_API_KEY not provided or invalid. Running in test mode with only test_tool available.");
    }

    // Initialize and connect transport
    const transport = new StdioServerTransport();
    await server.connect(transport);
    
    console.log("Composio MCP Server running on stdio");
  } catch (error) {
    console.error("Failed to initialize server:", error);
    process.exit(1);
  }
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});