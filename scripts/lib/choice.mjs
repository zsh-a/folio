/** Exercise the actual Coss trigger and portalled option, including keyboard dismissal. */
async function openChoices(trigger) {
  await trigger.click();
  const list = trigger.page().locator('[data-slot="select-list"]:visible');
  await list.waitFor();
  return list;
}

export async function readChoices(trigger) {
  const list = await openChoices(trigger);
  const choices = await list
    .getByRole("option")
    .evaluateAll((options) =>
      options.map((option) => ({ value: option.dataset.value, label: option.textContent.trim() })),
    );
  await trigger.page().keyboard.press("Escape");
  await list.waitFor({ state: "hidden" });
  return choices;
}

export async function selectChoice(trigger, value) {
  const list = await openChoices(trigger);
  const options = list.getByRole("option");
  const index = await options.evaluateAll(
    (items, target) => items.findIndex((item) => item.dataset.value === target),
    String(value),
  );
  if (index === -1) throw new Error(`Option not present: ${value}`);
  await options.nth(index).click();
  await list.waitFor({ state: "hidden" });
}
