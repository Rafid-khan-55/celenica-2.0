// Everything here is placeholder data for the demo. Edit freely, then reload the page.
var CONFIG = {
  eventName: "Celenica 2.0",
  registrationWindow: "1 January to 31 January 2027",
  eventDay: "19 February 2027",
  editAnswersUntil: "2027-02-05",   // last day people can change their contest answers (YYYY-MM-DD)
  // The real database. Both values are meant to be public. NEVER put a "secret" or "service_role" key here.
  // On the live site, contests, universities, dates and the payment number come from the database
  // (Supabase table editor, schema "app"), and the matching values below are used only by the offline demo.
  server: {
    url: "https://iydxebqkuzlkdxdzghhn.supabase.co",
    key: "sb_publishable_x8vNq_MG4VGFFa-uFLDL2w_hNvXEfBD"
  },
  idPrefix: "CEL-",
  payTo: "01XXXXXXXXX",            // demo placeholder, not a real number
  tshirtSizes: ["S", "M", "L", "XL", "XXL"],
  // Each contest: id (never change it once people register), name, type "solo" or "team", fee,
  // maxMembers, date, venue, about, rules, and the extra questions asked at registration (fields).
  segments: [
    { id: "solo", name: "Solo Challenge", type: "solo", fee: 200, maxMembers: 1,
      date: "19 February 2027, 10:00 AM", venue: "Demo room 101",
      about: "An individual problem solving round. Placeholder description for the demo.",
      rules: ["90 minutes", "No phones or outside help", "Bring your student ID card"],
      fields: [{ id: "year", label: "Year of study", required: true, options: ["1st", "2nd", "3rd", "4th"] }],
      // Shows "Submit your file" to a confirmed participant. CELID is replaced with their ID.
      // On the live site this comes from the table app.submissions instead.
      submit: { url: "https://example.com/upload?id=CELID", closes: "2027-02-05T23:59:59+06:00" } },
    { id: "team", name: "Team Challenge", type: "team", fee: 500, maxMembers: 3,
      date: "19 February 2027, 2:00 PM", venue: "Demo hall",
      about: "Teams solve an open design problem and present it. Placeholder description for the demo.",
      rules: ["1 to 3 members", "Members may be from different universities", "5 minute presentation"],
      fields: [{ id: "idea", label: "Your idea in one line", placeholder: "Can be changed later", required: false }] },
    { id: "quiz", name: "Engineering Quiz", type: "solo", fee: 100, maxMembers: 1,
      date: "19 February 2027, 11:30 AM", venue: "Demo room 102",
      about: "A written round followed by a stage round. Placeholder description for the demo.",
      rules: ["Top 8 reach the stage round", "No phones"],
      fields: [] },
    { id: "cad", name: "CAD Modelling", type: "solo", fee: 200, maxMembers: 1,
      date: "19 February 2027, 9:30 AM", venue: "Demo computer lab",
      about: "Model a given part against the clock. Placeholder description for the demo.",
      rules: ["2 hours", "Bring your own laptop with the software installed"],
      fields: [{ id: "software", label: "Software you will use", required: true,
                 options: ["SolidWorks", "Fusion 360", "AutoCAD", "Other"] }] },
    { id: "poster", name: "Poster Presentation", type: "team", fee: 300, maxMembers: 2,
      date: "19 February 2027, 12:00 PM", venue: "Demo corridor",
      about: "Present your research or idea on one poster. Placeholder description for the demo.",
      rules: ["1 or 2 members", "A1 size poster, printed by the team"],
      fields: [{ id: "title", label: "Poster title", required: true }] },
    { id: "showcase", name: "Project Showcase", type: "team", fee: 500, maxMembers: 4,
      date: "19 February 2027, 10:00 AM", venue: "Demo ground floor",
      about: "Show a working project to the judges. Placeholder description for the demo.",
      rules: ["1 to 4 members", "Bring your own equipment"],
      fields: [{ id: "title", label: "Project title", required: true },
               { id: "power", label: "Do you need a power socket?", required: true, options: ["Yes", "No"] }] }
  ],
  universities: [
    "BUET", "University of Dhaka", "RUET", "CUET", "KUET", "SUST", "Jahangirnagar University",
    "Jagannath University", "University of Rajshahi", "University of Chittagong", "Khulna University",
    "IUT", "MIST", "BUTEX", "DUET", "AUST", "BRAC University", "North South University",
    "East West University", "United International University", "AIUB", "IUB",
    "Daffodil International University"
  ]
};
if (typeof module !== "undefined") module.exports = CONFIG;
