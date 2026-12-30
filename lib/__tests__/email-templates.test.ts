import {
  newEventAnnouncementEmail,
  inviteEmail,
  cancellationEmail,
  matchResultsEmail,
} from '../email-templates';

describe('email templates', () => {
  const originalTz = process.env.NEXT_PUBLIC_TIMEZONE;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_TIMEZONE = 'America/Los_Angeles';
  });

  afterAll(() => {
    process.env.NEXT_PUBLIC_TIMEZONE = originalTz;
  });

  it('escapes user-controlled values in new event announcement emails', () => {
    const html = newEventAnnouncementEmail(
      {
        title: '<img src=x onerror=alert(1)>',
        date: new Date('2026-06-15T02:00:00.000Z'),
        address: '123 Main <script>bad()</script>',
      },
      'https://example.com/registrant?a=1&b=2'
    );

    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(html).not.toContain('<script>bad()</script>');
    expect(html).toContain('&lt;script&gt;bad()&lt;/script&gt;');
    expect(html).toContain('https://example.com/registrant?a=1&amp;b=2');
  });

  it('formats invite and cancellation dates in the configured timezone', () => {
    const date = new Date('2026-06-15T02:00:00.000Z'); // 7:00 PM PDT on June 14
    const invite = inviteEmail({ title: 'Summer Mixer', date, address: 'Town Hall' });
    const cancel = cancellationEmail({ title: 'Summer Mixer', date });

    expect(invite).toContain('PDT');
    expect(invite).toContain('June 14, 2026');
    expect(cancel).toContain('PDT');
    expect(cancel).toContain('June 14, 2026');
  });

  it('escapes match details in matchResultsEmail', () => {
    const html = matchResultsEmail(
      { title: '<b>Mixer</b>' },
      [
        {
          name: 'Alex <script>',
          pronouns: 'they/them"',
          categories: ['Poly Dating'],
          contact: 'IG: @alex&co',
        },
      ]
    );

    expect(html).toContain('&lt;b&gt;Mixer&lt;/b&gt;');
    expect(html).toContain('Alex &lt;script&gt;');
    expect(html).toContain('they/them&quot;');
    expect(html).toContain('IG: @alex&amp;co');
  });
});
