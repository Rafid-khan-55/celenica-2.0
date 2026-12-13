// Cleaning and formatting of typed values. Pure functions, no screen or data access.
(function (C) {
  "use strict";
  var BN_DIGITS = "০১২৩৪৫৬৭৮৯";

  function ascii(s) {
    return String(s == null ? "" : s).replace(/[০-৯]/g, function (d) { return BN_DIGITS.indexOf(d); }).trim();
  }

  C.text = {
    ascii: ascii,
    collapse: function (s) { return String(s || "").trim().replace(/\s+/g, " "); },
    isEmail: function (s) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s); },
    // "2027-02-05" becomes "5 February 2027".
    date: function (iso) {
      var p = String(iso).split("-");
      var months = ["January", "February", "March", "April", "May", "June", "July",
                    "August", "September", "October", "November", "December"];
      return Number(p[2]) + " " + months[p[1] - 1] + " " + p[0];
    },
    email: function (s) { return ascii(s).toLowerCase(); },
    // Returns +8801XXXXXXXXX, or null if it is not a Bangladeshi mobile number.
    phone: function (s) {
      var m = ascii(s).replace(/[\s\-().]/g, "").match(/^(?:\+?880|0)(1[3-9]\d{8})$/);
      return m ? "+880" + m[1] : null;
    },
    localPhone: function (p) { return "0" + p.slice(4, 8) + "-" + p.slice(8); },
    studentId: function (s) { return ascii(s).toUpperCase().replace(/[^\p{L}\p{N}]/gu, ""); },
    university: function (s) { return ascii(s).toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, ""); },
    trxId: function (s) { return ascii(s).toUpperCase().replace(/\s/g, ""); },
    refCode: function (s) { return ascii(s).toUpperCase().replace(/\s/g, ""); },
    // Same words in any order or case give the same key.
    nameKey: function (s) {
      return ascii(s).toLowerCase().split(/[^\p{L}\p{M}]+/u).filter(Boolean).sort().join(" ");
    }
  };
})(globalThis.Celenica = globalThis.Celenica || {});
