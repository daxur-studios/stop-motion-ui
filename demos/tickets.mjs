// Tests call these with a normal Playwright page. Recordings inject paced clicks.
export function tickets(page, click = (target) => target.click()) {
  const button = (name) => page.getByRole('button', { name });
  return {
    async open() {
      await click(button(/Missing receipt/));
      await page.getByRole('heading', { name: 'Missing receipt' }).waitFor();
    },
    async assign() {
      await click(button('Assign to me'));
      await button('Resolve ticket').waitFor();
    },
    async resolve() {
      await click(button('Resolve ticket'));
      await page.getByText('Ticket resolved', { exact: true }).waitFor();
      await page
        .getByTestId('count')
        .filter({ hasText: /^2 open$/ })
        .waitFor();
    },
  };
}
