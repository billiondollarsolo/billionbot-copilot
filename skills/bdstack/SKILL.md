---
name: bdstack
version: 2.0.0
description: |
  Built-in headless browser for web testing, QA, and dogfooding. Navigate any URL, read
  page content, click elements, fill forms, take screenshots, and run JavaScript — all via
  native browser tools. Use when you need to visit a website, test a feature, verify a
  deployment, check a page, or screenshot something.
allowed-tools:
  - browser_navigate
  - browser_snapshot
  - browser_click
  - browser_fill
  - browser_screenshot
  - browser_eval
  - browser_text
  - browser_close
---

## Available tools

The headless browser is built into this assistant as native tools. No setup required.

| Tool | What it does |
|------|-------------|
| `browser_navigate(url)` | Open a URL. Returns HTTP status + page title. |
| `browser_snapshot()` | Accessibility tree of the current page — shows all elements and their roles. |
| `browser_click(selector)` | Click an element by CSS selector or `text=...` pattern. |
| `browser_fill(selector, value)` | Fill an input field. |
| `browser_screenshot(path?)` | Screenshot the current page. Saves to path if given, otherwise returns base64. |
| `browser_eval(expression)` | Run JavaScript in the page context and return the result. |
| `browser_text()` | Return the visible text content of the page. |
| `browser_close()` | Close the browser and reset state. |

## Common workflows

### Check a page / verify a deployment
```
browser_navigate("https://yourapp.com")
browser_text()                          # read content
browser_eval("document.title")          # check title
browser_screenshot("/tmp/check.png")    # visual evidence
```

### Test a form
```
browser_navigate("https://yourapp.com/login")
browser_snapshot()                      # see all elements
browser_fill("input[name=email]", "test@example.com")
browser_fill("input[name=password]", "secret")
browser_click("button[type=submit]")
browser_text()                          # verify result
```

### Debug a page
```
browser_navigate("https://yourapp.com")
browser_eval("document.querySelectorAll('.error').length")  # count errors
browser_eval("window.__STATE__")        # read app state
browser_snapshot()                      # inspect structure
```

### Take an annotated screenshot
```
browser_navigate("https://yourapp.com")
browser_screenshot("/tmp/page.png")
```

## Tips

- Call `browser_snapshot()` first to understand the page structure before clicking or filling.
- Use `text=Button Label` as a selector when CSS selectors are complex.
- The browser persists between tool calls — navigate once, query many times.
- Call `browser_close()` when done to free resources.

