// Everything here is placeholder data for the demo. Edit freely, then reload the page.
var CONFIG = {
  eventName: "Celenica 2.0",
  registrationWindow: "1 January to 31 January 2027",
  eventDay: "19 February 2027",
  idPrefix: "CEL-",
  payTo: "01XXXXXXXXX",            // demo placeholder, not a real number
  tshirtSizes: ["S", "M", "L", "XL", "XXL"],
  segments: [
    { id: "solo", name: "Solo Challenge", type: "solo", fee: 200, maxMembers: 1 },
    { id: "team", name: "Team Challenge", type: "team", fee: 500, maxMembers: 3 }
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
