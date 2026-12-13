// One person, one ID. All duplicate checks for profiles are here.
(function (C) {
  "use strict";
  C.rules.profiles = function (ctx) {
    var config = ctx.config, state = ctx.state, api = ctx.api, text = C.text;

    api.createProfile = function (input) {
      var errors = {};
      var email = text.email(input.email);
      var name = text.collapse(input.name);
      var phone = text.phone(input.phone);
      var university = text.collapse(input.university);
      var studentId = text.studentId(input.studentId);

      if (!text.isEmail(email)) errors.email = "Enter a valid email address.";
      else if (api.findUserByEmail(email)) errors.email = "This email already has a profile.";
      if (name.length < 3) errors.name = "Enter your full name.";
      if (!phone) errors.phone = "Enter an 11 digit Bangladeshi mobile number.";
      else if (state.users.some(function (u) { return u.phone === phone; }))
        errors.phone = "This phone number is already used by another ID.";
      if (!university) errors.university = "Choose your university.";
      if (!studentId) errors.studentId = "Enter your student ID.";
      else if (university && state.users.some(function (u) {
        return text.university(u.university) === text.university(university) && u.studentId === studentId;
      })) errors.studentId = "This student ID from your university is already registered.";
      if (config.tshirtSizes.indexOf(input.tshirt) < 0) errors.tshirt = "Choose a T-shirt size.";
      if (Object.keys(errors).length) return C.result.fields(errors);

      var user = {
        id: config.idPrefix + String(state.nextUser++).padStart(4, "0"),
        email: email, name: name, phone: phone, university: university,
        studentId: studentId, tshirt: input.tshirt
      };
      state.users.push(user);
      ctx.changed();
      return C.result.ok({ user: user });
    };
  };
})(globalThis.Celenica = globalThis.Celenica || {});
