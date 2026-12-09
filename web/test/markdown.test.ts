import { describe, it, expect } from "vitest";
import { renderMarkdown } from "../worker/markdown";

describe("renderMarkdown", () => {
  it("splits paragraphs on blank lines", () => {
    expect(renderMarkdown("One.\n\nTwo.")).toBe("<p>One.</p>\n<p>Two.</p>");
  });

  it("renders ## as a subheading", () => {
    expect(renderMarkdown("## Around the field\n\nText.")).toBe("<h2>Around the field</h2>\n<p>Text.</p>");
  });

  it("renders bold and italic inline", () => {
    expect(renderMarkdown("A **bold** and *soft* word.")).toBe("<p>A <strong>bold</strong> and <em>soft</em> word.</p>");
  });

  it("escapes HTML before anything else is interpreted", () => {
    expect(renderMarkdown("<script>x</script> & \"q\"")).toBe("<p>&lt;script&gt;x&lt;/script&gt; &amp; &quot;q&quot;</p>");
  });

  it("does not interpret links, images or lists", () => {
    expect(renderMarkdown("[a](http://x) ![i](y)\n\n- item")).toBe("<p>[a](http://x) ![i](y)</p>\n<p>- item</p>");
  });
});
