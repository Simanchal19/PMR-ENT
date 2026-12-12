export type StoreCategoryId =
  | "electrical"
  | "plumbing"
  | "steel"
  | "cement"
  | "hardware"
  | "other";

export interface ProductCategoryItem {
  id: StoreCategoryId;
  filterLabel: string;
  title: string;
  shortDesc: string;
  image: string;
  imageAlt: string;
  subItems: string[];
}

export interface FeaturedProduct {
  id: string;
  name: string;
  categoryId: StoreCategoryId;
  categoryLabel: string;
  description: string;
  image: string;
  imageAlt: string;
  verifiedBrand?: string;
}

export interface CustomerSegment {
  id: string;
  title: string;
  description: string;
  image: string;
  imageAlt: string;
}

export const PRODUCT_CATEGORIES: ProductCategoryItem[] = [
  {
    id: "electrical",
    filterLabel: "Electrical",
    title: "ELECTRICAL PRODUCTS",
    shortDesc:
      "Complete wiring, switching, illumination, and circuit protection supplies for residential and commercial builds.",
    image: "/images/cat-electrical.jpg",
    imageAlt: "Electrical wires, modular switches, LED lights, and MCB distribution boards",
    subItems: [
      "Wires & Cables",
      "Switches & Sockets",
      "LED Lights",
      "MCB & Distribution Boards",
      "Electrical Accessories",
    ],
  },
  {
    id: "plumbing",
    filterLabel: "Plumbing",
    title: "PLUMBING MATERIALS",
    shortDesc:
      "Durable piping systems, precision fittings, and sanitary fixtures engineered for leak-free water supply and drainage.",
    image: "/images/cat-plumbing.jpg",
    imageAlt: "PVC, CPVC, and UPVC pipes with fittings, valves, and faucets",
    subItems: [
      "PVC Pipes",
      "CPVC Pipes",
      "UPVC Pipes",
      "Pipe Fittings",
      "Taps & Faucets",
      "Plumbing Accessories",
    ],
  },
  {
    id: "steel",
    filterLabel: "Iron & Steel",
    title: "IRON & STEEL",
    shortDesc:
      "Structural reinforcement bars, iron rods, steel sections, and binding wire for dependable load-bearing strength.",
    image: "/images/cat-steel.jpg",
    imageAlt: "TMT reinforcement bars, iron rods, steel sections, and binding wire",
    subItems: [
      "TMT Bars",
      "Iron Rods",
      "Steel Sections",
      "Binding Wire",
      "Other Steel Products",
    ],
  },
  {
    id: "cement",
    filterLabel: "Cement",
    title: "CEMENT & CONSTRUCTION",
    shortDesc:
      "Core masonry and structural binding materials to support foundations, slabs, plastering, and general site execution.",
    image: "/images/cat-cement.jpg",
    imageAlt: "Stacked cement bags, concrete blocks, and construction essentials",
    subItems: [
      "Cement",
      "Concrete-related Materials",
      "Construction Essentials",
      "Building Supplies",
    ],
  },
  {
    id: "hardware",
    filterLabel: "Hardware",
    title: "HARDWARE & TOOLS",
    shortDesc:
      "Practical site tools, industrial fasteners, nuts, bolts, and everyday hardware essentials for trades and builders.",
    image: "/images/cat-hardware.jpg",
    imageAlt: "Hand tools, fasteners, nuts, bolts, and construction hardware",
    subItems: [
      "Hand Tools",
      "Fasteners",
      "Nuts & Bolts",
      "Construction Hardware",
    ],
  },
  {
    id: "other",
    filterLabel: "Other Materials",
    title: "OTHER BUILDING MATERIALS",
    shortDesc:
      "Supporting site consumables, surface prep products, and essential allied materials for complete project continuity.",
    image: "/images/cat-other.jpg",
    imageAlt: "General construction supplies and essential finishing building materials",
    subItems: [
      "General Construction Supplies",
      "Essential Building Products",
      "Related Materials",
    ],
  },
];

export const FEATURED_PRODUCTS: FeaturedProduct[] = [
  {
    id: "prod-elec-wires",
    name: "Insulated Copper Wires & Cables",
    categoryId: "electrical",
    categoryLabel: "Electrical",
    description:
      "Multi-strand building wires and power cables suitable for concealed residential and commercial conduit wiring.",
    image: "/images/cat-electrical.jpg",
    imageAlt: "Insulated copper wires and electrical cables",
  },
  {
    id: "prod-elec-mcb",
    name: "MCB & Distribution Boards",
    categoryId: "electrical",
    categoryLabel: "Electrical",
    description:
      "Circuit protection breakers, modular enclosures, switches, sockets, and LED lighting accessories for safe installations.",
    image: "/images/cat-electrical.jpg",
    imageAlt: "MCB distribution boards and modular electrical switches",
  },
  {
    id: "prod-plumb-pipes",
    name: "PVC, CPVC & UPVC Piping Systems",
    categoryId: "plumbing",
    categoryLabel: "Plumbing",
    description:
      "Hot and cold water supply pipes alongside heavy-duty drainage pipes and matching solvent-weld fittings.",
    image: "/images/cat-plumbing.jpg",
    imageAlt: "PVC, CPVC, and UPVC plumbing pipes and fittings",
  },
  {
    id: "prod-plumb-faucets",
    name: "Taps, Faucets & Plumbing Accessories",
    categoryId: "plumbing",
    categoryLabel: "Plumbing",
    description:
      "Everyday bathroom and utility taps, control valves, elbows, tees, and essential plumbing installation hardware.",
    image: "/images/cat-plumbing.jpg",
    imageAlt: "Taps, faucets, and plumbing accessories",
  },
  {
    id: "prod-steel-tmt",
    name: "TMT Reinforcement Bars & Iron Rods",
    categoryId: "steel",
    categoryLabel: "Iron & Steel",
    description:
      "Ribbed reinforcement bars and iron rods across common structural diameters for footings, columns, beams, and slabs.",
    image: "/images/cat-steel.jpg",
    imageAlt: "TMT bars and iron reinforcement rods",
  },
  {
    id: "prod-steel-binding",
    name: "Steel Sections & Binding Wire",
    categoryId: "steel",
    categoryLabel: "Iron & Steel",
    description:
      "Structural steel angles, channels, flats, and annealed binding wire for rebar tying and fabrication work.",
    image: "/images/cat-steel.jpg",
    imageAlt: "Steel sections and coiled binding wire",
  },
  {
    id: "prod-cement-bags",
    name: "Construction Grade Cement Bags",
    categoryId: "cement",
    categoryLabel: "Cement",
    description:
      "Fresh-batch cement suitable for structural concreting, RCC slabs, brickwork masonry, and smooth interior plastering.",
    image: "/images/cat-cement.jpg",
    imageAlt: "Construction cement bags on pallet",
  },
  {
    id: "prod-cement-essentials",
    name: "Concrete & Masonry Essentials",
    categoryId: "cement",
    categoryLabel: "Cement",
    description:
      "Core concrete-related building supplies and site materials to keep foundation and superstructure work moving smoothly.",
    image: "/images/cat-cement.jpg",
    imageAlt: "Concrete blocks and general construction materials",
  },
  {
    id: "prod-hw-tools",
    name: "Site Hand Tools & Measuring Gear",
    categoryId: "hardware",
    categoryLabel: "Hardware",
    description:
      "Dependable wrenches, hammers, pliers, cutters, and layout tools built for daily contractor and workshop use.",
    image: "/images/cat-hardware.jpg",
    imageAlt: "Construction hand tools on workbench",
  },
  {
    id: "prod-hw-fasteners",
    name: "Fasteners, Nuts, Bolts & Hardware",
    categoryId: "hardware",
    categoryLabel: "Hardware",
    description:
      "Hex bolts, nuts, anchors, screws, hinges, and structural fixing hardware for timber, metal, and masonry joints.",
    image: "/images/cat-hardware.jpg",
    imageAlt: "Fasteners, nuts, bolts, and construction hardware",
  },
  {
    id: "prod-other-general",
    name: "Allied Building & Finishing Supplies",
    categoryId: "other",
    categoryLabel: "Other Materials",
    description:
      "Surface preparation compounds, waterproofing essentials, adhesives, and general site consumables for finishing stages.",
    image: "/images/cat-other.jpg",
    imageAlt: "General building and finishing construction supplies",
  },
];

export const CUSTOMER_SEGMENTS: CustomerSegment[] = [
  {
    id: "homeowners",
    title: "Homeowners",
    description:
      "Single-source material guidance for residential home building, renovations, and household repairs.",
    image: "/images/cat-cement.jpg",
    imageAlt: "Residential home building materials",
  },
  {
    id: "contractors",
    title: "Contractors",
    description:
      "Consistent supply across structural, electrical, plumbing, and finishing trades to avoid site delays.",
    image: "/images/cat-steel.jpg",
    imageAlt: "Materials for civil and site contractors",
  },
  {
    id: "builders",
    title: "Builders & Developers",
    description:
      "Multi-category material coordination supporting multi-unit residential and mixed-use developments.",
    image: "/images/hero-construction.jpg",
    imageAlt: "Bulk construction materials for builders and developers",
  },
  {
    id: "construction-companies",
    title: "Construction Companies",
    description:
      "Dependable sourcing of core iron, steel, cement, and hardware essentials for active project sites.",
    image: "/images/about-warehouse.jpg",
    imageAlt: "Organized construction supply depot",
  },
  {
    id: "electricians",
    title: "Electricians",
    description:
      "Wires, cables, switches, MCBs, distribution boards, and installation accessories ready for enquiry.",
    image: "/images/cat-electrical.jpg",
    imageAlt: "Electrical wiring and switchgear supplies",
  },
  {
    id: "plumbers",
    title: "Plumbers",
    description:
      "PVC, CPVC, and UPVC piping systems, fittings, taps, and faucets for clean site execution.",
    image: "/images/cat-plumbing.jpg",
    imageAlt: "Plumbing pipes, valves, and fittings",
  },
  {
    id: "commercial-projects",
    title: "Commercial Projects",
    description:
      "Comprehensive material supply covering rough-in infrastructure through final hardware fit-out.",
    image: "/images/cat-hardware.jpg",
    imageAlt: "Commercial construction hardware and tools",
  },
];
