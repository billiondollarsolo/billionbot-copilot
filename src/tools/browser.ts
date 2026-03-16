import { defineTool } from "@github/copilot-sdk";
import type { Tool } from "@github/copilot-sdk";
import type { Browser, Page } from "playwright";

// Lazy singleton — browser starts on first use, persists across tool calls.
let _browser: Browser | null = null;
let _page: Page | null = null;

async function getPage(): Promise<Page> {
  if (_page && !_page.isClosed()) return _page;

  // Lazy import so the module loads fine even if playwright isn't installed
  const { chromium } = await import("playwright");

  if (!_browser || !_browser.isConnected()) {
    _browser = await chromium.launch({ headless: true });
  }
  _page = await _browser.newPage();
  return _page;
}

// Clean up on process exit
process.on("exit", () => {
  _browser?.close().catch(() => {});
});

// --- Individual tools ---

const navigateTool = defineTool("browser_navigate", {
  description:
    "Navigate the headless browser to a URL. Returns the page title. " +
    "Use this to open any webpage before inspecting or interacting with it.",
  parameters: {
    type: "object",
    properties: {
      url: { type: "string", description: "The URL to navigate to" },
    },
    required: ["url"],
  },
  handler: async (params) => {
    const { url } = params as { url: string };
    try {
      const page = await getPage();
      const response = await page.goto(url, {
        waitUntil: "domcontentloaded",
        timeout: 30_000,
      });
      const title = await page.title();
      const status = response?.status() ?? "unknown";
      return `Navigated to ${url} (HTTP ${status}). Title: "${title}"`;
    } catch (err: unknown) {
      return `Error navigating to ${url}: ${(err as Error).message}`;
    }
  },
});

const snapshotTool = defineTool("browser_snapshot", {
  description:
    "Returns the ARIA snapshot of the current page as structured text. " +
    "Shows interactive elements with their roles, names, and states.",
  parameters: {},
  handler: async () => {
    try {
      const page = await getPage();
      const snapshot = await page.locator("body").ariaSnapshot();
      return snapshot || "Page has no accessible content.";
    } catch (err: unknown) {
      return `Error: ${(err as Error).message}`;
    }
  },
});

const clickTool = defineTool("browser_click", {
  description:
    "Click an element on the current page by CSS selector or accessible name. " +
    "Use browser_snapshot first to find selectors.",
  parameters: {
    type: "object",
    properties: {
      selector: {
        type: "string",
        description: "CSS selector or text to click (e.g. 'button#submit', 'text=Sign in')",
      },
    },
    required: ["selector"],
  },
  handler: async (params) => {
    const { selector } = params as { selector: string };
    try {
      const page = await getPage();
      await page.click(selector, { timeout: 10_000 });
      return `Clicked: ${selector}`;
    } catch (err: unknown) {
      return `Error clicking "${selector}": ${(err as Error).message}`;
    }
  },
});

const fillTool = defineTool("browser_fill", {
  description: "Fill a form input or textarea with a value.",
  parameters: {
    type: "object",
    properties: {
      selector: { type: "string", description: "CSS selector for the input" },
      value: { type: "string", description: "Value to type into the field" },
    },
    required: ["selector", "value"],
  },
  handler: async (params) => {
    const { selector, value } = params as { selector: string; value: string };
    try {
      const page = await getPage();
      await page.fill(selector, value, { timeout: 10_000 });
      return `Filled "${selector}" with value.`;
    } catch (err: unknown) {
      return `Error filling "${selector}": ${(err as Error).message}`;
    }
  },
});

const screenshotTool = defineTool("browser_screenshot", {
  description:
    "Take a screenshot of the current page. " +
    "Returns a base64-encoded PNG, or saves to a file path if provided.",
  parameters: {
    type: "object",
    properties: {
      path: {
        type: "string",
        description: "Optional file path to save the screenshot (e.g. /tmp/screenshot.png)",
      },
    },
  },
  handler: async (params) => {
    const { path } = (params ?? {}) as { path?: string };
    try {
      const page = await getPage();
      if (path) {
        await page.screenshot({ path, fullPage: false });
        return `Screenshot saved to ${path}`;
      }
      const buffer = await page.screenshot({ fullPage: false });
      return `data:image/png;base64,${buffer.toString("base64")}`;
    } catch (err: unknown) {
      return `Error taking screenshot: ${(err as Error).message}`;
    }
  },
});

const evalTool = defineTool("browser_eval", {
  description:
    "Run a JavaScript expression in the current page context and return the result as a string. " +
    "Useful for reading values, checking states, or interacting with the page's JS.",
  parameters: {
    type: "object",
    properties: {
      expression: {
        type: "string",
        description: "JavaScript expression to evaluate (e.g. 'document.title')",
      },
    },
    required: ["expression"],
  },
  handler: async (params) => {
    const { expression } = params as { expression: string };
    try {
      const page = await getPage();
      const result = await page.evaluate(expression);
      return result !== undefined ? String(result) : "(undefined)";
    } catch (err: unknown) {
      return `Error evaluating JS: ${(err as Error).message}`;
    }
  },
});

const textTool = defineTool("browser_text", {
  description:
    "Return the visible text content of the current page, cleaned of excess whitespace. " +
    "Use this to read page content without full DOM structure.",
  parameters: {},
  handler: async () => {
    try {
      const page = await getPage();
      const text = await page.evaluate(
        'document.body?.innerText ?? ""'
      ) as string;
      const MAX = 4000;
      return text.length > MAX
        ? text.slice(0, MAX) + "\n… (truncated)"
        : text || "(no text content)";
    } catch (err: unknown) {
      return `Error: ${(err as Error).message}`;
    }
  },
});

const closeTool = defineTool("browser_close", {
  description:
    "Close the browser and reset its state. " +
    "Use this to start fresh or free resources when done browsing.",
  parameters: {},
  handler: async () => {
    try {
      if (_page && !_page.isClosed()) await _page.close();
      if (_browser?.isConnected()) await _browser.close();
      _page = null;
      _browser = null;
      return "Browser closed. Next browser call will start a fresh session.";
    } catch (err: unknown) {
      return `Error closing browser: ${(err as Error).message}`;
    }
  },
});

export function createBrowserTools(): Tool[] {
  return [
    navigateTool,
    snapshotTool,
    clickTool,
    fillTool,
    screenshotTool,
    evalTool,
    textTool,
    closeTool,
  ];
}
