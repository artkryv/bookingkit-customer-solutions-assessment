# Task 1 — Merchant-facing diagnosis email

I would adapt the reply to the merchant’s preferred language. Since bookingkit works with both English- and German-speaking merchants, I prepared both versions.

## English

Subject: Re: Booking widget not visible after website update

Hi [Name],

Thanks for reaching out. I understand that the booking widget disappeared after the new version of your website went live, although nothing was changed in bookingkit.

Please send me the link to the affected page and, if possible, a screenshot of where the widget should appear. I’ll first check the page directly on my side.

Since the issue started after the website update, the most likely cause is related to how the widget is embedded on the new site. The widget is loaded through a small piece of code on the website, so during a relaunch it can sometimes happen that this code is not carried over correctly, is placed in the wrong part of the page, or is prevented from loading by the new website setup.

Once I have the link, I’ll check whether the widget code is still present on the page, whether it is loading correctly, and whether the page shows any obvious blocking issue. I’ll get back to you with a first assessment as soon as possible, usually within the same business day.

If the cause is related to the website implementation, I’ll summarize the finding in a way that your web agency can quickly act on.

Best regards,
Artem  
Customer Solutions Team  


## German

Betreff: Re: Buchungswidget nach Website-Update nicht sichtbar

Hallo [Name],

vielen Dank für Ihre Nachricht. Ich verstehe, dass das Buchungswidget nach dem Relaunch Ihrer Website nicht mehr angezeigt wird, obwohl in bookingkit nichts geändert wurde.

Bitte senden Sie mir den Link zur betroffenen Seite und, falls möglich, einen Screenshot der Stelle, an der das Widget erscheinen sollte. Ich prüfe die Seite dann zunächst direkt von meiner Seite aus.

Da das Problem nach dem Website-Update aufgetreten ist, liegt die Ursache vermutlich in der Einbindung auf der neuen Website. Das Widget wird über einen kleinen Code auf der Seite geladen. Bei einem Relaunch kann es daher passieren, dass dieser Code nicht korrekt übernommen wurde, an einer falschen Stelle eingebunden ist oder durch die neue Website-Konfiguration am Laden gehindert wird.

Sobald ich den Link habe, prüfe ich, ob der Widget-Code noch auf der Seite vorhanden ist, ob er korrekt geladen wird und ob auf der Seite ein offensichtliches Problem beim Laden des Widgets auftritt. Danach melde ich mich so schnell wie möglich, in der Regel noch am selben Arbeitstag, mit einer ersten Einschätzung und einem klaren nächsten Schritt zurück.

Falls die Ursache in der Website-Implementierung liegt, fasse ich die genaue Ursache verständlich zusammen, damit Ihre Webagentur sie schnell beheben kann.

Mit freundlichen Grüßen  
Artem

# Task 2 — Widget integration

The bookingkit embed code works on a plain HTML page, but in a React app I should not simply paste the `<script>` tag into JSX. React renders JSX as part of its virtual DOM flow and script tags inserted this way are not a reliable way to load and execute third-party widgets.

Instead, I added the widget container with the required `id` and `data-cw` attribute, and loaded the bookingkit script dynamically inside `useEffect`. This makes the script load once when the component mounts and allows me to handle loading and error states properly.

# Task 3 — Connect tour selection to the widget

The original implementation opened a custom booking modal when a user clicked a tour card or the “Quick Book” button. That modal contained a fake two-step checkout flow with booking details, payment fields, and a success screen, but it was not connected to bookingkit.

I removed the dummy modal because it created a misleading booking path that could not create a real booking in bookingkit. Clicking a tour card or the “Quick Book” button now triggers a smooth scroll to the bookingkit widget section, where the real booking flow is handled by the embedded bookingkit widget.

# Task 4 — Loading and error states

I added a loading state while the external bookingkit script is being loaded. If the script fails to load, the booking section shows a user-friendly error message instead of staying empty.

Once the script is ready, the embedded bookingkit widget renders its own booking flow and handles its own follow-up requests.

# Verification

I verified the integration in the browser using DevTools:

- In the Network tab, I confirmed that the bookingkit widget script loads from the provided sandbox URL.

- In the Elements tab, I confirmed that the page contains the required `div#bookingKitContainer` with the provided `data-cw` value. I also confirmed that the bookingkit script injects its own inner widget markup into that container after loading.

- I confirmed that the bookingkit sandbox widget renders on the page.

- I tested the tour cards and “Quick Book” buttons and confirmed that they trigger a smooth scroll to the bookingkit widget section.

- I confirmed that the previous fake booking/payment modal no longer opens.

- I tested the initial script loading under throttled network conditions and confirmed that the React loading state appears while the external bookingkit script is loading.

## Task 5 — Availability badges

I implemented the optional bookingkit API availability badge.

The app requests an OAuth access token using the provided sandbox credentials, caches the token in `sessionStorage` with a small safety margin before expiry, then fetches `/events` and `/dates` for the next 10 days. The app matches the event from `/events` to the availability dates by comparing the event ID with `date.event_id`.

The badge logic follows the requested thresholds: “Almost full” for occupancy above 80%, “Selling fast” above 50%, “Only N spots left” when fewer than 5 spots are available, and “Sold out” when there are no available dates or no available slots. Sold-out cards are visually dimmed.

During local testing, all available dates returned by the sandbox API had `available_slots: 10`, so the event was not sold out and did not qualify for the “Only N spots left” badge. The response also did not expose `capacity` and `booked` values, so I could not honestly calculate `total_booked / total_capacity` for the occupancy-based badges. In that case, the implementation does not show an occupancy-based urgency badge instead of hardcoding one.

The mock tour cards do not include bookingkit event IDs, so I added a small matching helper that first tries to match the bookingkit event title to a tour title and falls back to the primary tour card when the sandbox event title does not correspond to any mock tour title.

The API integration does not block the page render. If the API request fails, the page still works normally and logs a warning instead of breaking the UI.

During repeated refresh testing, the sandbox OAuth endpoint sometimes returned `429 Too Many Requests`. To reduce unnecessary requests, I added token caching and reuse of pending OAuth requests.