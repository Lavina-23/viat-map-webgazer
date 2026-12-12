// Dataset Latihan Viat-map (Toulmin Argument Reading Comprehension - Level A2)
// Setiap latihan memiliki 1 Claim, 1 Ground (Fakta) Benar + 2 Pengecoh, 1 Warrant (Alasan) Benar + 2 Pengecoh.

const VIAT_MAP_QUESTIONS = [
    {
        id: "Q1",
        title: "Text 1: Plastic Bags in the Ocean",
        passage: "Many plastic bags end up in the ocean every year. Sea turtles often think floating plastic bags are jellyfish. They eat the plastic bags by mistake. This blocks their stomachs and can kill them.",
        claim: "Shops should stop giving out single-use plastic bags to protect sea turtles.",
        grounds: [
            { id: "G1", text: "Sea turtles eat plastic bags because they look like jellyfish, and this can kill them.", is_correct: true },
            { id: "G2", text: "Plastic bags are made from oil in large factories.", is_correct: false },
            { id: "G3", text: "Many supermarkets sell cloth bags near the cashier.", is_correct: false }
        ],
        warrants: [
            { id: "W1", text: "If a plastic item kills sea animals, stopping its use helps keep them safe.", is_correct: true },
            { id: "W2", text: "Making plastic in factories uses a lot of energy.", is_correct: false },
            { id: "W3", text: "Cloth bags are strong and can be used many times.", is_correct: false }
        ]
    },
    {
        id: "Q2",
        title: "Text 2: Teenagers and Morning Sleep",
        passage: "Many teenagers do not get enough sleep at night. Studies show that teens who sleep less than seven hours feel very tired in the morning. They find it hard to remember lessons. They also get stressed more easily in class.",
        claim: "High schools should start one hour later in the morning.",
        grounds: [
            { id: "G1", text: "Teens who sleep less than seven hours have trouble remembering lessons in the morning.", is_correct: true },
            { id: "G2", text: "School cafeterias serve warm breakfast before the first class.", is_correct: false },
            { id: "G3", text: "Many teenagers use their phones to watch videos at night.", is_correct: false }
        ],
        warrants: [
            { id: "W1", text: "Starting school later gives students more sleep so they can learn better in class.", is_correct: true },
            { id: "W2", text: "Eating a healthy breakfast gives students energy for sports.", is_correct: false },
            { id: "W3", text: "Parents should limit phone time before bed.", is_correct: false }
        ]
    },
    {
        id: "Q3",
        title: "Text 3: Green Roofs in Hot Cities",
        passage: "Big cities are often much hotter than the countryside. Concrete buildings and dark roofs hold a lot of heat. Tests show that roofs covered with grass and plants are up to 8°C cooler than normal roofs.",
        claim: "Cities should put green roofs on all new office buildings.",
        grounds: [
            { id: "G1", text: "Tests show that roofs with grass and plants are up to 8°C cooler than normal roofs.", is_correct: true },
            { id: "G2", text: "Tall office buildings need strong steel to stay safe.", is_correct: false },
            { id: "G3", text: "City parks give families a nice place to walk on weekends.", is_correct: false }
        ],
        warrants: [
            { id: "W1", text: "Adding cooler roofs to new buildings helps lower the heat in big cities.", is_correct: true },
            { id: "W2", text: "Strong steel helps tall buildings stay safe during strong winds.", is_correct: false },
            { id: "W3", text: "Walking in parks helps people stay healthy and happy.", is_correct: false }
        ]
    }
];
