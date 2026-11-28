export type View = { title: string; html: string };

const tiles = `
<div class="grid">
  <div class="tile"><h3>Driver Licenses</h3><ul><li><a href="#/licenses/renew">Renew a driver license</a></li><li><a href="#/licenses/replace">Replace a lost license</a></li><li><a href="#/licenses/real-id">Get a REAL ID</a></li></ul></div>
  <div class="tile"><h3>Vehicles</h3><ul><li><a href="#/vehicles">Registration services</a></li><li><a href="#/vehicles/title">Transfer a title</a></li><li><a href="#/vehicles/plates">Special plates</a></li></ul></div>
  <div class="tile"><h3>Online Services</h3><ul><li><a href="#/address">Change of address</a></li><li><a href="#/appointments">Make an appointment</a></li><li><a href="#/tickets">Pay a parking ticket</a></li></ul></div>
  <div class="tile"><h3>Resources</h3><ul><li><a href="#/forms">Forms &amp; publications</a></li><li><a href="#/handbook">Driver handbook</a></li><li><a href="#/fees">Fee calculator</a></li></ul></div>
</div>`;

export const routes: Record<string, View> = {
  '/': {
    title: 'Westerly DMV Home',
    html: `<div class="alert">Field offices are closed on state holidays. Many services are available online. <a href="#/holidays">See holiday hours</a></div>
<h1>Welcome to the Westerly DMV</h1>
<p>Find services for driver licenses, ID cards, vehicle registration and more. <a href="#/online">See all online services</a> or <a href="#/offices">find an office near you</a>.</p>
${tiles}
<div class="links"><a href="#/news">News releases</a><a href="#/surveys">Customer survey</a><a href="#/commercial">Commercial drivers</a><a href="#/dealers">For dealers</a><a href="#/seniors">Senior drivers</a></div>`,
  },
  '/vehicles': {
    title: 'Vehicle Registration | Westerly DMV',
    html: `<h1>Vehicle Registration</h1>
<p>Registration must be renewed every year. You can renew online, by mail or at a field office.</p>
<div class="grid">
  <div class="tile"><h3>Registration Renewal</h3><p>Renew before your sticker expires to avoid late fees.</p><a href="#/renew">Registration renewal</a></div>
  <div class="tile"><h3>New Registration</h3><p>For vehicles bought out of state or new to Westerly.</p><a href="#/vehicles/new">Register a vehicle</a></div>
  <div class="tile"><h3>Smog Checks</h3><p>Some vehicles need a smog check first.</p><a href="#/smog">Smog check rules</a></div>
  <div class="tile"><h3>Planned Non-Operation</h3><p>Not driving your car this year?</p><a href="#/pno">File for PNO</a></div>
</div>
<div class="links"><a href="#/fees">Registration fees</a><a href="#/stickers">Replace a sticker</a><a href="#/forms">Registration forms</a></div>`,
  },
  '/renew': {
    title: 'Registration Renewal | Westerly DMV',
    html: `<h1>Registration Renewal</h1>
<div class="alert">You will need your license plate number and the last 5 digits of your vehicle identification number (VIN).</div>
<p>Most people can renew online in about 5 minutes. If your renewal notice says a smog check is required, finish that first.</p>
<div class="btns"><a class="btn" href="#/renew/plate">Start online renewal</a><a class="btn ghost" href="#/renew/mail">Renew by mail</a></div>
<div class="links"><a href="#/fees">Check renewal fees</a><a href="#/renew/late">Late renewal</a><a href="#/kiosk">Use a kiosk</a></div>`,
  },
  '/renew/plate': {
    title: 'Renewal Step 1 of 3 | Westerly DMV',
    html: `<h1>Renewal: Vehicle Information</h1><p>Step 1 of 3</p>
<form class="card" data-next="#/renew/insurance">
<label for="plate">License plate number <span class="hint">Example: 8ABC123</span></label><input id="plate" type="text" autocomplete="off">
<label for="vin">Last 5 digits of the VIN <span class="hint">Found on your renewal notice</span></label><input id="vin" type="text" autocomplete="off">
<p class="error" hidden>Please fill in both fields.</p>
<div class="btns"><button class="btn" type="submit">Continue</button><a class="btn ghost" href="#/renew">Back</a></div>
</form>`,
  },
  '/renew/insurance': {
    title: 'Renewal Step 2 of 3 | Westerly DMV',
    html: `<h1>Renewal: Insurance</h1><p>Step 2 of 3</p>
<form class="card" data-next="#/renew/review">
<p><strong>Is this vehicle covered by liability insurance?</strong></p>
<label class="radio"><input type="radio" name="ins" value="yes"> Yes, it is insured</label>
<label class="radio"><input type="radio" name="ins" value="no"> No, it is not insured</label>
<p class="error" hidden>Please choose an answer.</p>
<div class="btns"><button class="btn" type="submit">Continue</button><a class="btn ghost" href="#/renew/plate">Back</a></div>
</form>`,
  },
  '/renew/review': {
    title: 'Renewal Step 3 of 3 | Westerly DMV',
    html: `<h1>Renewal: Review</h1><p>Step 3 of 3</p>
<div class="card"><table><tr><td>Registration fee</td><td>$72.00</td></tr><tr><td>Vehicle license fee</td><td>$96.00</td></tr><tr><td><strong>Total (practice only)</strong></td><td><strong>$168.00</strong></td></tr></table>
<p>This is a practice site, so no payment is taken.</p>
<div class="btns"><a class="btn" href="#/renew/done">Finish practice renewal</a><a class="btn ghost" href="#/renew/insurance">Back</a></div></div>`,
  },
  '/renew/done': {
    title: 'Renewal Complete | Westerly DMV',
    html: `<h1>You are all set</h1><div class="card"><p>Your practice renewal is complete. A real site would mail your new sticker in about 10 days.</p><a href="#/">Back to home</a></div>`,
  },
  '/address': {
    title: 'Change of Address | Westerly DMV',
    html: `<h1>Change of Address</h1><p>Tell us within 10 days of moving.</p>
<form class="card" data-next="#/address/done">
<label for="street">New street address</label><input id="street" type="text" autocomplete="off">
<label for="city">City</label><input id="city" type="text" autocomplete="off">
<label for="zip">ZIP code</label><input id="zip" type="text" autocomplete="off">
<p class="error" hidden>Please fill in every field.</p>
<div class="btns"><button class="btn" type="submit">Submit address change</button><a class="btn ghost" href="#/">Cancel</a></div>
</form>`,
  },
  '/address/done': { title: 'Address Updated | Westerly DMV', html: `<h1>Address updated</h1><div class="card"><p>Practice address change saved on this page only.</p><a href="#/">Back to home</a></div>` },
};

export function notFound(path: string): View {
  return { title: 'Westerly DMV', html: `<h1>This page is part of the pretend site</h1><p>${path.replace(/[<>&]/g, '')} is not built in the practice site. <a href="#/">Go to the home page</a></p>${tiles}` };
}
