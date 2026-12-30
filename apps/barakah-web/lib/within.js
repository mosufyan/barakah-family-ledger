/** The work's own answer, or an error once this many seconds have passed. The work itself goes on. */
export function within(seconds, work, message = "The database did not answer in time") {
  let timer;
  const late = new Promise((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error(message)), seconds * 1000);
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}
