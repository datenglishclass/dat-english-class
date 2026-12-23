/** Christmas look: on by itself from 10 to 31 December (Vietnam time), every year. */
const FROM_DAY = 10;

/**
 * Runs before the first paint and marks <html data-noel>. All the Christmas CSS hangs on that mark,
 * so pages that were built ahead of time still switch on and off on the right day.
 * ?noel=1 or ?noel=0 shows the other look, for checking.
 */
export const NOEL_SCRIPT = `(function(){try{var q=/[?&]noel=([01])/.exec(location.search);var d=new Date(Date.now()+252e5);if(q?q[1]==="1":d.getUTCMonth()===11&&d.getUTCDate()>=${FROM_DAY})document.documentElement.setAttribute("data-noel","")}catch(e){}})()`;
