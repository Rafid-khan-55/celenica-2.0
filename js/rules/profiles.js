// One person, one ID. All duplicate checks for profiles are here.
(function (C) {
  "use strict";
  C.rules.profiles = function (ctx) {
    var config = ctx.config, state = ctx.state, api = ctx.api, text = C.text;

    // selfId: the profile being edited, so it does not count as its own duplicate.
    api.checkProfile = function (input, selfId) {
      var errors = {};
      var email = text.email(input.email);
      var name = text.collapse(input.name);
      var phone = text.phone(input.phone);
      var typed = text.collapse(input.university);
      var university = api.findUniversity(typed) || typed;
      var studentId = text.studentId(input.studentId);
      var others = state.users.filter(function (u) { return u.id !== selfId; });

      if (!text.isEmail(email)) errors.email = "Enter a valid email address.";
      else if (others.some(function (u) { return u.email === email; })) errors.email = "This email already has a profile.";
      if (name.length < 3) errors.name = "Enter your full name.";
      if (!phone) errors.phone = "Enter an 11 digit Bangladeshi mobile number.";
      else if (others.some(function (u) { return u.phone === phone; }))
        errors.phone = "This phone number is already used by another ID.";
      if (!university) errors.university = "Choose your university.";
      else if (!api.findUniversity(university) && university.length < 6)
        errors.university = "Type the full name of your university.";
      if (!studentId) errors.studentId = "Enter your student ID.";
      else if (university && others.some(function (u) {
        return text.university(u.university) === text.university(university) && u.studentId === studentId;
      })) errors.studentId = "This student ID from your university is already registered.";
      if (config.tshirtSizes.indexOf(input.tshirt) < 0) errors.tshirt = "Choose a T-shirt size.";
      return { errors: errors, value: { email: email, name: name, phone: phone, university: university,
                                        studentId: studentId, tshirt: input.tshirt } };
    };

    api.createProfile = function (input) {
      var check = api.checkProfile(input);
      if (Object.keys(check.errors).length) return C.result.fields(check.errors);
      var user = Object.assign({ id: config.idPrefix + String(state.nextUser++).padStart(4, "0") }, check.value);
      api.queueUniversity(user.university);
      state.users.push(user);
      ctx.changed();
      return C.result.ok({ user: user });
    };

    function save(user, input) {
      var check = api.checkProfile(input, user.id);
      if (Object.keys(check.errors).length) return C.result.fields(check.errors);
      api.queueUniversity(check.value.university);
      Object.assign(user, check.value);
      ctx.changed();
      return C.result.ok({ user: user });
    }

    // Participants change only name, phone and T-shirt. Email, university and student ID are
    // what stop duplicates, so only the organisers can change those (adminUpdateProfile).
    api.updateProfile = function (userId, input) {
      var user = api.user(userId);
      if (!user) return C.result.message("Unknown participant.");
      if (input.tshirt !== user.tshirt && api.sizesLocked && api.sizesLocked())
        return C.result.fields({ tshirt: "T-shirt sizes are locked because the shirts are being ordered." });
      return save(user, Object.assign({}, user, { name: input.name, phone: input.phone, tshirt: input.tshirt }));
    };
    api.adminUpdateProfile = function (userId, input) {
      var user = api.user(userId);
      return user ? save(user, input) : C.result.message("Unknown participant.");
    };
  };
})(globalThis.Celenica = globalThis.Celenica || {});
