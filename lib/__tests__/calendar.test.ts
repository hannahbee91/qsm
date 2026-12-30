import { generateICS } from '../calendar';

describe('generateICS', () => {
  it('produces RFC 5545 compliant invite with UID, DTSTAMP, METHOD, CRLF, and escaped text', () => {
    const ics = generateICS({
      id: 'evt-123',
      title: 'June, Mixer; Pride',
      date: new Date('2026-06-15T02:00:00.000Z'),
      address: '123 Main St, Bend; OR\nSuite 2',
      status: 'UPCOMING',
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    expect(ics).toContain('\r\n');
    expect(ics).toContain('METHOD:REQUEST\r\n');
    expect(ics).toContain('UID:evt-123@qsm\r\n');
    expect(ics).toMatch(/DTSTAMP:\d{8}T\d{6}Z\r\n/);
    expect(ics).toContain('SUMMARY:Queer Speed Meet: June\\, Mixer\\; Pride\r\n');
    expect(ics).toContain('LOCATION:123 Main St\\, Bend\\; OR\\nSuite 2\r\n');
    expect(ics).toContain('DTSTART:20260615T020000Z\r\n');
    expect(ics).toContain('DTEND:20260615T030000Z\r\n');
  });
});
