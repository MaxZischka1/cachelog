# Blockline marketing website

Static HTML, CSS and a small local inquiry script. Preview with:

```sh
cd website
python3 -m http.server 8793
```

## Before publication

- Blockline is the selected working brand. Complete trademark and domain checks before public launch; an unrelated game already uses the name ([blockline.city](https://blockline.city/about/)). Add canonical URLs and a deployed social sharing image only after the domain is known.
- Set the operator-approved business inbox in `pilot-config.js`. In the default empty configuration, the inquiry form prepares a draft locally; it never sends, stores or claims submission. With an approved inbox it opens the visitor's email client. Test the complete email flow with a real external inbox before deploying. If collecting leads server-side later, use a suitable privacy notice, spam protection and explicit confirmation.
- Link an approved, published privacy policy, terms and support channel before using the website for real-data recruitment.
- Update the public pilot status in step with the launch review. Radio is experimental; native field validation is still outstanding.
- No fake release dates, testimonials, customer names or results. The illustrated 18-person day is fictional. Existing app screenshots are from the old web demo; replace with a validated signed-device build when available.

Run the dependency-free site acceptance checks with `node --test website/site.test.cjs`.
