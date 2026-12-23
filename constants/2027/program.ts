// ICAA 2027 program schedule. This one file drives the program page.
// The downloadable PDFs are separate files, so update those too when this changes.

export type Mode = "Online" | "Physical";

export interface Paper {
  start: string;
  end: string;
  /** Paper ID */
  pid: number;
  title: string;
  /** "Last, First; Last, First*" exactly as in the official schedule */
  authors: string;
}

/** One line of the inaugural session, e.g. "Welcome Address" by someone. */
export interface InauguralItem {
  /** e.g. "11:15 AM" */
  start: string;
  end: string;
  /** e.g. "Welcome Address" */
  title: string;
  /** e.g. "Prof. Name Surname" */
  person?: string;
  /** Designation lines shown under the name, one per entry */
  roles?: string[];
}

export type ProgramItem =
  | { kind: "break"; start: string; end: string; title: string }
  | { kind: "event"; start: string; end: string; title: string }
  | { kind: "inaugural"; start: string; end: string; title: string }
  | {
      kind: "talk";
      type: "Keynote Session" | "Plenary Session";
      /** Set only for talks given online; adds an "Online" tag. */
      mode?: "Online";
      start: string;
      end: string;
      title: string;
      speaker: string;
      affiliation: string;
      chair: string;
    }
  | {
      kind: "technical";
      number: number;
      chair: string;
      mode: Mode;
      papers: Paper[];
    };

export interface ProgramDay {
  day: number;
  weekday: string;
  /** e.g. "January 06, 2027" */
  date: string;
  items: ProgramItem[];
}

export const PROGRAM_VENUE =
  "Swami Vivekananda Auditorium, Heritage Institute of Technology, Kolkata";
export const PROGRAM_DATES = "6 – 8 January 2027";

/**
 * Details of the Inauguration Ceremony (Day 1). NOT DECIDED YET, so it is empty
 * and the page shows "to be announced". Add items here and the ceremony becomes
 * an expandable timeline on the page. Example:
 *
 *   {
 *     start: "11:15 AM",
 *     end: "11:20 AM",
 *     title: "Welcome Address",
 *     person: "Prof. Name Surname",
 *     roles: ["General Chair, ICAA 2027", "Professor, Dept. of CSE"],
 *   },
 */
export const INAUGURAL_SESSION: InauguralItem[] = [];

const p = (
  start: string,
  end: string,
  pid: number,
  title: string,
  authors: string,
): Paper => ({ start, end, pid, title, authors });

export const PROGRAM: ProgramDay[] = [
  {
    day: 1,
    weekday: "Wednesday",
    date: "January 06, 2027",
    items: [
      {
        kind: "event",
        start: "09:00 AM",
        end: "09:45 AM",
        title: "Registration",
      },
      {
        kind: "technical",
        number: 1,
        chair:
          "Prof. Dinabandhu Bhandari, Heritage Institute of Technology, Kolkata",
        mode: "Online",
        papers: [
          p(
            "09:45 AM",
            "09:57 AM",
            56,
            "Phase-Sensing Maps for Deterministic Spectrum Sensing of Selective Frequency-Hopping Emitters",
            "Chakraborty, Samarjit*; Ali, Syed; Goh, Joseph; Carter, Nicholas; Anderson, James",
          ),
          p(
            "09:57 AM",
            "10:09 AM",
            36,
            "Sustained Temporal Dominating Sets",
            "DONDI, Riccardo*; Hosseinzadeh, Mehdi",
          ),
          p(
            "10:09 AM",
            "10:21 AM",
            39,
            "Multi-Capacity Greedy Online Facility Assignment on Cycles: Exact Gap Recurrences and Symmetry-Reduced Algorithm",
            "Riad, Md. Rawha Siddiqi; Rahat, Md. Tanzeem; Hasan, Dr. Md. Manzurul*",
          ),
          p(
            "10:21 AM",
            "10:33 AM",
            75,
            "Restricted Minimal Linear Languages: Transition-System Semantics and ESO Definability",
            "G L, Praveen; K S, Sunil*",
          ),
          p(
            "10:33 AM",
            "10:45 AM",
            48,
            "An Empirical Analysis of Randomized Algorithms for Linear Search",
            "Restanio, Jacob; Subramani, A.; Subramani, K.*",
          ),
        ],
      },
      { kind: "break", start: "10:45 AM", end: "11:15 AM", title: "High Tea" },
      {
        kind: "inaugural",
        start: "11:15 AM",
        end: "12:20 PM",
        title: "Inauguration Ceremony",
      },
      {
        kind: "talk",
        type: "Keynote Session",
        start: "12:20 PM",
        end: "01:20 PM",
        title: "At Most How Many Edges Can a Quasiplanar Graph Have?",
        speaker: "Prof. János Pach",
        affiliation: "Renyi Institute Budapest, Hungary & EPFL, Switzerland",
        chair:
          "Prof. Bhaswar B. Bhattacharya, National University of Singapore (NUS)",
      },
      { kind: "break", start: "01:20 PM", end: "02:20 PM", title: "Lunch" },
      {
        kind: "talk",
        type: "Plenary Session",
        mode: "Online",
        start: "02:20 PM",
        end: "03:05 PM",
        title:
          "Communication-Efficient Federated Learning Through Sparse Evolutionary Training and Multi-Objective Swarm Optimization",
        speaker: "Prof. Danilo Pelusi",
        affiliation: "University of Teramo, Italy",
        chair:
          "Prof. Susmita Sur Kolay, Visiting Professor, School of VLSI Technology, IIEST",
      },
      {
        kind: "technical",
        number: 2,
        chair:
          "Prof. Susmita Sur Kolay, Visiting Professor, School of VLSI Technology, IIEST",
        mode: "Online",
        papers: [
          p(
            "03:05 PM",
            "03:17 PM",
            154,
            "One Color Preprocessing Improves DSATUR",
            "Nouira, Adam; Isenmann, Lucas*",
          ),
          p(
            "03:17 PM",
            "03:29 PM",
            140,
            "Semantic-Aware Spatial Co-location Pattern Mining over Large-scale POI Data",
            "Pham, Thanhduy; Duong, Vanhiep; Tran, Vanha*",
          ),
        ],
      },
      {
        kind: "break",
        start: "03:29 PM",
        end: "03:45 PM",
        title: "Tea/Coffee",
      },
      {
        kind: "technical",
        number: 3,
        chair: "Prof. Sanjoy Saha, Jadavpur University",
        mode: "Physical",
        papers: [
          p(
            "03:45 PM",
            "04:00 PM",
            3,
            "Uncertainty-Aware Neuro-Symbolic Continual Learning for Reliable Mental Health Screening under Instrument Shift",
            "Pal, Sayan*; Karmakar, Rahul",
          ),
          p(
            "04:00 PM",
            "04:15 PM",
            128,
            "MindMesh: A Hierarchical Multi-Task Transformer Framework for Multi-Class Mental Health Disorder Detection",
            "Denre, Shreya*",
          ),
          p(
            "04:15 PM",
            "04:30 PM",
            133,
            "Fusing Convolutional and Transformer Representations for Facial Biomarker-Based ASD Screening",
            "Samanta, Debosmita; Basak, Dipanjan; Bhatta, Shinjan; Sarkar, Joydeep; Sen, Mekhla; Datta, Piyali*; Chandra, Subhadip",
          ),
          p(
            "04:30 PM",
            "04:45 PM",
            45,
            "MobiUNet: A Lightweight Multi-Task Framework for Brain Tumor Segmentation and Slice-Level Classification with Explainability and Approximate 3D Visualization",
            "Gupta, Maitreya*; Ghosh, Avra; Sinha Chaudhury, Sheli",
          ),
          p(
            "04:45 PM",
            "05:00 PM",
            67,
            "Agent-Native Workflow Design: Principles and the Complexity of Minimum-Cost Redesign",
            "Sanyal, Suman*",
          ),
        ],
      },
    ],
  },
  {
    day: 2,
    weekday: "Thursday",
    date: "January 07, 2027",
    items: [
      {
        kind: "talk",
        type: "Plenary Session",
        mode: "Online",
        start: "09:45 AM",
        end: "10:30 AM",
        title: "Predictive Outage Mitigation using An Autonomous Framework",
        speaker: "Dr. Maharaj Mukherjee",
        affiliation: "Bank of America, New York, USA",
        chair:
          "Prof. Mandar Mitra, Indian Statistical Institute (ISI), Kolkata",
      },
      {
        kind: "technical",
        number: 4,
        chair:
          "Prof. Mandar Mitra, Indian Statistical Institute (ISI), Kolkata",
        mode: "Online",
        papers: [
          p(
            "10:30 AM",
            "10:42 AM",
            91,
            "Enhancing Cross-Lingual Transfer of Hybrid Latent Reasoning for Low-Resource Languages",
            "Nam, Dang Phuong; Hieu, Nguyen Van; Truong, Nguyen Nam; Hung, Phan Duy*",
          ),
          p(
            "10:42 AM",
            "10:54 AM",
            34,
            "Private and Structural: Translating English–Vietnamese Scientific Documents with Multimodal LLMs",
            "Hung, Nguyen Manh; Thanh, Nguyen Huu; Anh, Khuat Duc; Hung, Phan Duy*",
          ),
          p(
            "10:54 AM",
            "11:06 AM",
            157,
            "Manga Text Detection and EN-VI Translation using a Pure Python Deep Learning Pipeline",
            "Duong, Trinh Viet; Bao, Dong Ngoc Gia; Duc, Pham Minh; Hung, Phan Duy*",
          ),
          p(
            "11:06 AM",
            "11:18 AM",
            137,
            "Capacity-Aware Pressure-Based Reinforcement Learning for Traffic Signal Control",
            "Banerjee, Sounak*",
          ),
        ],
      },
      {
        kind: "break",
        start: "11:20 AM",
        end: "11:35 AM",
        title: "Tea/Coffee",
      },
      {
        kind: "technical",
        number: 5,
        chair: "Prof. Bhabani P. Sinha, SNU, ex-Professor, ISI, Kolkata",
        mode: "Physical",
        papers: [
          p(
            "11:35 AM",
            "11:50 AM",
            126,
            "Construction of the Maximum (n-2) pairwise Edge-Disjoint Spanning Trees in L(Kₙ)",
            "Sinha, Antika*; Saha, Sanjoy Kumar; Basuchowdhuri, Partha",
          ),
          p(
            "11:50 AM",
            "12:05 PM",
            98,
            "Detection of Strikethrough and Inserted Words in Handwritten Bengali-Text Document",
            "Dutta, Kalpita*; Mondal, Soumyadeep; Chaudhuri, Bidyut Baran",
          ),
          p(
            "12:05 PM",
            "12:20 PM",
            163,
            "Covering all Blue Points and Minimum Red Points by an Arbitrary Oriented Geometric Object",
            "Sadhu, Sanjib*",
          ),
          p(
            "12:20 PM",
            "12:35 PM",
            62,
            "Counterexample-Guided Conflict Pruning for Repeated Multi-Agent Path Finding in Warehouse Grids",
            "Chakraborty, Shubha*; Karmakar, Rahul",
          ),
          p(
            "12:35 PM",
            "12:50 PM",
            85,
            "An Empirical Analysis of a Certifying Algorithm For Horn Constraint Systems",
            "Oshoba, Theophilus; Wojciechowski, Piotr*",
          ),
          p(
            "12:50 PM",
            "01:05 PM",
            89,
            "A Predictive Framework for Base-n Radix Sort Optimization",
            "Pandey, Atharv; Kuppusamy, Lakshmanan*",
          ),
          p(
            "01:05 PM",
            "01:20 PM",
            161,
            "CivicFix: An AI-Assisted Geospatial Framework for Explainable Civic-Grievance Prioritization and Verified Resolution",
            "Dutta, Jhalak*",
          ),
        ],
      },
      { kind: "break", start: "01:20 PM", end: "02:20 PM", title: "Lunch" },
      {
        kind: "technical",
        number: 6,
        chair:
          "Prof. Bhargab B. Bhattacharya, ANRF Professor, IIEST Sibpur, ex-Prof. ISI Kolkata",
        mode: "Physical",
        papers: [
          p(
            "02:20 PM",
            "02:35 PM",
            82,
            "Glacial Lake Detection Using Multi-Spectral Remote Sensing Imagery",
            "De, Kaninika; Saha, Maheeyan; Agarwal, Muskan; Datta, Saptarshi; Tarafdar, Anurina*",
          ),
          p(
            "02:35 PM",
            "02:50 PM",
            64,
            "A New Data Centric MCDM-based Optimization Algorithm for Municipal Landfill Site Selection",
            "Bhaduri, Prodip*; Gazi, Kamal Hossain; Bhattacharya, Paritosh; Das, Jadav Chandra; Mondal, Sankar Prasad",
          ),
        ],
      },
      {
        kind: "talk",
        type: "Plenary Session",
        start: "02:50 PM",
        end: "03:35 PM",
        title:
          "Testing the Correctness of Random Samplers: From Theory to Practice and Back Again",
        speaker: "Prof. Sourav Chakraborty",
        affiliation: "Indian Statistical Institute (ISI), Kolkata, India",
        chair:
          "Prof. Bhargab B. Bhattacharya, ANRF Professor, IIEST Sibpur, ex-Prof. ISI Kolkata",
      },
      {
        kind: "technical",
        number: 7,
        chair:
          "Prof. (Dr.) Sujay Saha, Heritage Institute of Technology, Kolkata",
        mode: "Online",
        papers: [
          p(
            "03:35 PM",
            "03:47 PM",
            22,
            "Diabetes Prediction Using Machine Learning: A Comparative Evaluation",
            "Sood, Shivani; Das, Avik; Prabha, Chander*; Alharthi, Walaa Jamal; Khan, Mohammad Zubair",
          ),
          p(
            "03:47 PM",
            "03:59 PM",
            8,
            "Dentition Driven Cow Age Estimation Using a Hybrid Deep Feature Condenser Architecture",
            "D, Swaroop*; Guru, D S",
          ),
          p(
            "03:59 PM",
            "04:11 PM",
            59,
            "A Comparative Analysis of Artificial Neural Networks (ANN) and Homotopy Perturbation Method for Integer and Fractional Order Two-Dimensional Brusselator Systems",
            "Sangvikar, Veena; Ghode, Krishna*; Takale, Kalyanrao",
          ),
          p(
            "04:11 PM",
            "04:23 PM",
            72,
            "An Optimized Vision Transformer Framework for Classifying Ecological Patches in Assam using GIS",
            "Borah, Tirthanka; Baruah, Pragyat Jyoti; Paul, Arnab*; Nath, Akash; Nath, Arun Jyoti",
          ),
          p(
            "04:23 PM",
            "04:35 PM",
            81,
            "Facial-cue Reinforced Affective Model Engine for Action-Unit assisted FER (FRAME): Application on Ambiguous Emotions",
            "Singh, Rimjhim*; Gera, Aaryan; Reddy, V Sathwik; Kothapalli, Aditya",
          ),
          p(
            "04:35 PM",
            "04:47 PM",
            143,
            "Dynamic Queries for Mutable Genome Assemblies over Fixed Multiresolution Contact Matrices",
            "Serdiukov, Aleksandr*; Zamyatin, Anton",
          ),
          p(
            "04:47 PM",
            "04:59 PM",
            2,
            "Learning from Visual Proofs: Neural Models for Network Property Verification",
            "Khatun, Sonia; Swapnil, Ahmmad Nur; Ahmed, Reyan*; Rahman, Md. Saidur",
          ),
        ],
      },
      {
        kind: "break",
        start: "05:00 PM",
        end: "05:30 PM",
        title: "Hot & Sour Soup with Snacks",
      },
      {
        kind: "event",
        start: "05:30 PM",
        end: "08:00 PM",
        title: "Cultural Programme",
      },
      {
        kind: "event",
        start: "08:00 PM",
        end: "09:00 PM",
        title: "Conference Banquet",
      },
    ],
  },
  {
    day: 3,
    weekday: "Friday",
    date: "January 08, 2027",
    items: [
      {
        kind: "talk",
        type: "Plenary Session",
        start: "09:45 AM",
        end: "10:30 AM",
        title: "Bipartite Matching is in NC",
        speaker: "Dr. Sumanta Ghosh",
        affiliation: "Indian Statistical Institute (ISI), Kolkata, India",
        chair: "Prof. Subhamoy Maitra, Indian Statistical Institute, Kolkata",
      },
      {
        kind: "technical",
        number: 8,
        chair: "Prof. Subhamoy Maitra, Indian Statistical Institute, Kolkata",
        mode: "Physical",
        papers: [
          p(
            "10:30 AM",
            "10:45 AM",
            47,
            "A Lightweight and Privacy-Preserving Lattice-Based Authentication Scheme for Post-Quantum IoT",
            "Sahu, Kamini*; Kumar, Abhimanyu",
          ),
          p(
            "10:45 AM",
            "11:00 AM",
            152,
            "HC2QW: A 4D Hyper Chaotic Chen system controlled Quantum Walk Framework For Secure Image Encryption",
            "Chatterjee, Pradipto; Maji, Arnab*",
          ),
        ],
      },
      {
        kind: "break",
        start: "11:00 AM",
        end: "11:15 AM",
        title: "Tea/Coffee",
      },
      {
        kind: "technical",
        number: 9,
        chair: "Prof. Ansuman Banerjee, Indian Statistical Institute, Kolkata",
        mode: "Physical",
        papers: [
          p(
            "11:15 AM",
            "11:30 AM",
            44,
            "A Comparative Study of Autoregressive Transformer and Hierarchical Graph Neural Network Approaches for Style-Conditioned Drum Pattern Generation",
            "Datta, Ankana*; Pal, Anustuv",
          ),
          p(
            "11:30 AM",
            "11:45 AM",
            70,
            "A Lightweight Offline Mobile Disaster Assistant Using Quantized Small Language Models",
            "Ghosal, Rohit*; Bhagat, Gaurav; Middya, Asif Iqbal; Roy, Sarbani",
          ),
          p(
            "11:45 AM",
            "12:00 PM",
            84,
            "Variational and Influence Attentive Encoders for Unlearning in Graph Recommender Systems",
            "Dasgupta, Shuvayu*; Tibarewal, Dhruv; Saha, Sujay",
          ),
          p(
            "12:00 PM",
            "12:15 PM",
            131,
            "Unified Multimodal Summarization Using Transformer-Based Architectures and Hybrid Extractive-Abstractive Techniques",
            "Dey, Swagnik; Sarkar, Adrita; Pal, Trisha; Guha Majumdar, Sreeja; Basu, Subhrajyoti; Roy, Santanu*",
          ),
          p(
            "12:15 PM",
            "12:30 PM",
            135,
            "Does Better Retrieval Mean Better Distractors? Investigating Misconception-Aware Pipelines for Mathematics MCQs",
            "Barnwal, Ashmita*; Naskar, Sudip Kumar",
          ),
          p(
            "12:30 PM",
            "12:45 PM",
            26,
            "A Metaheuristics Chaining Strategy for Task Offloading in Internet of Medical Things",
            "Roy, Sathi*",
          ),
        ],
      },
      { kind: "break", start: "12:45 PM", end: "01:45 PM", title: "Lunch" },
      {
        kind: "technical",
        number: 10,
        chair:
          "Prof. Debranjan Sarkar, Heritage Institute of Technology, Kolkata",
        mode: "Online",
        papers: [
          p(
            "01:45 PM",
            "01:57 PM",
            110,
            "Online Algorithms for Threshold-Based Refresh Scheduling: Competitive Bounds and a Smooth Policy for Wireless Sensor Networks",
            "S P, Panimalar*",
          ),
          p(
            "01:57 PM",
            "02:09 PM",
            15,
            "Patient-Grouped Evaluation for Feature-Efficient Superpixel-Based Brain Tumor Segmentation",
            "Sarkar, Dr. Kanishka; Banerjee, Satavisha; Ajij, Dr. Md*",
          ),
          p(
            "02:09 PM",
            "02:21 PM",
            13,
            "A Hybrid Reinforcement Learning Approach for Indoor Delivery Robot Navigation",
            "Bui, Van Hieu*",
          ),
          p(
            "02:21 PM",
            "02:33 PM",
            107,
            "LLM-Augmented Proactive Corridor Clearing via Q-Learning-based V2I Signal Control",
            "Kundu, Anindita*",
          ),
          p(
            "02:33 PM",
            "02:45 PM",
            77,
            "A Model-Based Development Framework for Scenario-Driven Validation of Autonomous Mobile Robots",
            "Agarwal, Naval*",
          ),
          p(
            "02:45 PM",
            "02:57 PM",
            86,
            "Last Mile Delivery Optimization",
            "Mondal, Sakib*",
          ),
          p(
            "02:57 PM",
            "03:09 PM",
            141,
            "Stability-Aware Multi-Ratio Scanline for Robust Lane Keeping on Edge Autonomous Vehicles",
            "Pham, Vanchuong; Nguyen, Hongvan; Khuat, Ducanh; Tran, Vanha*",
          ),
        ],
      },
      {
        kind: "break",
        start: "03:10 PM",
        end: "03:30 PM",
        title: "Tea/Coffee",
      },
      {
        kind: "technical",
        number: 11,
        chair: "Prof. Anindya Sen, Heritage Institute of Technology, Kolkata",
        mode: "Online",
        papers: [
          p(
            "03:30 PM",
            "03:42 PM",
            83,
            "Confidence-Guided Metaheuristic Portfolio for Joint Offloading and Scheduling in Mobile Edge Computing",
            "Dam, Santanu*; Mandal, Gopa; Mandal, Ongkar; Dasgupta, Kousik; Chattopadhyay, Abir",
          ),
          p(
            "03:42 PM",
            "03:54 PM",
            7,
            "DiffGeo-GNN: Diffusion-Geometry Neighborhoods for Message Passing on Heterophilic Graphs",
            "Malik, Nidhi*; Rohila, Amit",
          ),
          p(
            "03:54 PM",
            "04:06 PM",
            111,
            "A Scenario Stratified Evaluation Method for Measuring Prompt Injection Resilience in Tool Augmented LLM Agents",
            "S P, Panimalar*",
          ),
          p(
            "04:06 PM",
            "04:18 PM",
            151,
            "Fine-Tuning Results for Ethnomedicinal Visual Question Answering through LAVE accuracy",
            "Duwarah, Gayatri*; Sarmah, Nitumani; Bhattacharyya, Rupam; Duwarah, Gayatri; DebRoy, Ishian",
          ),
        ],
      },
      {
        kind: "event",
        start: "04:20 PM",
        end: "05:00 PM",
        title: "Valedictory Session",
      },
    ],
  },
];

/** Start and end of any item (a technical session spans its papers). */
export const itemTime = (item: ProgramItem): { start: string; end: string } =>
  item.kind === "technical"
    ? {
        start: item.papers[0].start,
        end: item.papers[item.papers.length - 1].end,
      }
    : { start: item.start, end: item.end };

/**
 * Schedule PDFs behind the download buttons. They are supplied by hand: put
 * them in public/2027/schedule/ under exactly these names. A button is shown only
 * if its file is there.
 */
export const FULL_SCHEDULE_PDF =
  "/2027/schedule/ICAA-2027-Program-Schedule.pdf";
export const daySchedulePdf = (day: number) =>
  `/2027/schedule/ICAA-2027-Day-${day}-Schedule.pdf`;
