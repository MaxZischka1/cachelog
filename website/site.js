(() => {
  const form = document.getElementById("pilot-form");
  if (!form) return;
  const email = window.BLOCKLINE_PILOT_EMAIL || "";
  const validInbox = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  const note = document.getElementById("pilot-note");
  const result = document.getElementById("pilot-result");
  const draft = document.getElementById("pilot-draft");
  const message = document.getElementById("pilot-message");
  if (validInbox) {
    document.getElementById("pilot-submit").textContent = "Open email inquiry";
    note.textContent =
      "Opens your email app with an inquiry. Nothing is sent until you send it yourself.";
  }
  document.getElementById("pilot-submit").disabled = false;
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    const lines = [
      "Hello Blockline,",
      "",
      "I’m interested in the spring pilot.",
      "Company: " + data.get("company"),
      "Role: " + data.get("role"),
      "Crews: " + (data.get("crews") || "Not specified"),
      "Email: " + data.get("email"),
      "Current workflow: " + (data.get("workflow") || "Not specified"),
    ];
    draft.value = lines.join("\n");
    result.hidden = false;
    message.textContent = validInbox
      ? "Review the draft in your email app. No inquiry has been sent yet."
      : "Draft prepared. The pilot inbox is not configured yet; copy your inquiry to keep it.";
    if (validInbox)
      window.location.href =
        "mailto:" +
        email +
        "?subject=" +
        encodeURIComponent("Blockline pilot inquiry") +
        "&body=" +
        encodeURIComponent(draft.value);
    draft.focus();
  });
  document.getElementById("pilot-copy").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(draft.value);
      message.textContent = "Inquiry copied. Nothing has been sent.";
    } catch {
      draft.focus();
      draft.select();
      message.textContent = "Select and copy the inquiry manually.";
    }
  });
})();
