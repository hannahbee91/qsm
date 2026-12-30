import { escapeHtml, sanitizeHeaderValue } from '../html';

describe('html helpers', () => {
  it('escapes HTML special characters', () => {
    expect(escapeHtml(`<script>alert("x" & 'y')</script>`)).toBe(
      '&lt;script&gt;alert(&quot;x&quot; &amp; &#39;y&#39;)&lt;/script&gt;'
    );
  });

  it('strips CR/LF characters from email header values', () => {
    expect(sanitizeHeaderValue("Alice\r\nBcc: attacker@evil.com\n")).toBe(
      'Alice Bcc: attacker@evil.com'
    );
  });
});
