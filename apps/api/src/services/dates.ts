const karachiDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit',
});

/** The shop's calendar date (YYYY-MM-DD), whatever timezone the PC is set to. */
export const shopToday = (now: Date = new Date()): string => karachiDate.format(now);
