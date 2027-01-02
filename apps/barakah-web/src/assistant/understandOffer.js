/** The small offer inside the assistant: once for each version of the notice, on this device. It only opens the notice. */
import { icon } from "../daily/icons.js";

const key = (member) => `barakah-understand-offer:${member}`;

export const offerHtml = () => `<section class="assistant-understand" data-assistant-understand aria-label="Understand me better">
    <i data-css="background:#8C6BB8">${icon("sparkles")}</i>
    <div><strong>Understand me better</strong><p>Optional: let an outside AI service read your questions, so Barakah understands them better. It's off now.</p>
      <div class="assistant-understand-do"><button type="button" class="primary" data-assistant-understand-open>Turn on</button><button type="button" class="ghost" data-assistant-understand-no>Not now</button></div></div>
  </section>`;

/**
 * @param {{ member: string, load: () => Promise<any>, open: () => void, store?: Storage }} o
 */
export function understandOffer({ member, load, open, store = globalThis.localStorage }) {
  let version = "";
  const answered = () => {
    // Without storage it may be offered again, which is better than failing.
    try { store.setItem(key(member), version); } catch { /* private window */ }
  };
  return {
    /** Whether to show it: the household has it, this person has not turned it on, and has not answered this notice here. */
    async wanted() {
      try {
        const choice = await load();
        if (!choice?.available || choice.on || !choice.notice?.version) return false;
        version = choice.notice.version;
        return store.getItem(key(member)) !== version;
      } catch {
        return false;
      }
    },
    open() { answered(); open(); },
    dismiss: answered,
  };
}
