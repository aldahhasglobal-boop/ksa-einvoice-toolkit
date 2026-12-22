'use strict';
/* ksa-einvoice-toolkit: Saudi e-invoicing helpers that run anywhere (browser or Node), no network, no dependencies.
   Original work of ART OF INTELLIGENCE (https://art-of-intelligence.web.app/ar/tools), Apache-2.0 licence (see LICENSE and NOTICE). */
module.exports = {
  wave: require('./lib/wave-checker.js'),
  qr: require('./lib/zatca-qr.js'),
  customers: require('./lib/customer-cleaner.js'),
};
