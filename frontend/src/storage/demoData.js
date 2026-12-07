/**
 * Mechanical port of backend/src/main/java/com/smartlibrary/seed/DemoDataCatalog.java.
 * The values are copied verbatim so the browser seed keeps the original IDs,
 * statuses, credentials, and relationships. Do not edit by hand; update the
 * backend catalog first when the demo dataset changes.
 */

export const DEMO_PASSWORD = "Demo123!"

export const USERS = [
  {
    "fullName": "Olivia Bennett",
    "email": "demo.librarian1@example.com",
    "phoneNumber": "555-0101",
    "role": "LIBRARIAN"
  },
  {
    "fullName": "Marcus Reed",
    "email": "demo.librarian2@example.com",
    "phoneNumber": "555-0102",
    "role": "LIBRARIAN"
  },
  {
    "fullName": "Ava Mitchell",
    "email": "demo.member01@example.com",
    "phoneNumber": "555-0201",
    "role": "MEMBER"
  },
  {
    "fullName": "Noah Patel",
    "email": "demo.member02@example.com",
    "phoneNumber": "555-0202",
    "role": "MEMBER"
  },
  {
    "fullName": "Mia Kowalski",
    "email": "demo.member03@example.com",
    "phoneNumber": "555-0203",
    "role": "MEMBER"
  },
  {
    "fullName": "Ethan Berg",
    "email": "demo.member04@example.com",
    "phoneNumber": "555-0204",
    "role": "MEMBER"
  },
  {
    "fullName": "Sofia Alvarez",
    "email": "demo.member05@example.com",
    "phoneNumber": "555-0205",
    "role": "MEMBER"
  },
  {
    "fullName": "Liam O'Connor",
    "email": "demo.member06@example.com",
    "phoneNumber": "555-0206",
    "role": "MEMBER"
  },
  {
    "fullName": "Chloe Nakamura",
    "email": "demo.member07@example.com",
    "phoneNumber": "555-0207",
    "role": "MEMBER"
  },
  {
    "fullName": "Mason Delgado",
    "email": "demo.member08@example.com",
    "phoneNumber": "555-0208",
    "role": "MEMBER"
  },
  {
    "fullName": "Isabella Novak",
    "email": "demo.member09@example.com",
    "phoneNumber": "555-0209",
    "role": "MEMBER"
  },
  {
    "fullName": "Lucas Ferreira",
    "email": "demo.member10@example.com",
    "phoneNumber": "555-0210",
    "role": "MEMBER"
  },
  {
    "fullName": "Harper Lindqvist",
    "email": "demo.member11@example.com",
    "phoneNumber": "555-0211",
    "role": "MEMBER"
  },
  {
    "fullName": "Elijah Amin",
    "email": "demo.member12@example.com",
    "phoneNumber": "555-0212",
    "role": "MEMBER"
  },
  {
    "fullName": "Priya Raman",
    "email": "demo.admin@example.com",
    "phoneNumber": "555-0100",
    "role": "ADMIN"
  }
]

export const CATEGORIES = [
  {
    "name": "Fiction",
    "description": "Literary and contemporary fiction."
  },
  {
    "name": "Science Fiction",
    "description": "Speculative fiction about science, technology, and future societies."
  },
  {
    "name": "Fantasy",
    "description": "Magic, secondary worlds, and epic quests."
  },
  {
    "name": "Mystery & Thriller",
    "description": "Crime, detective, and suspense novels."
  },
  {
    "name": "Romance",
    "description": "Relationship-driven love stories."
  },
  {
    "name": "History",
    "description": "Accounts of past civilizations, peoples, and events."
  },
  {
    "name": "Science & Technology",
    "description": "Popular science and technology writing."
  },
  {
    "name": "Computers & Programming",
    "description": "Software design, engineering practice, and languages."
  },
  {
    "name": "Business & Economics",
    "description": "Management, strategy, systems, and investing."
  },
  {
    "name": "Self-Help",
    "description": "Personal productivity, habits, and psychology."
  },
  {
    "name": "Biography",
    "description": "Lives of notable public figures."
  },
  {
    "name": "Children's Literature",
    "description": "Books written for young readers."
  }
]

export const BOOKS = [
  {
    "title": "To Kill a Mockingbird",
    "author": "Harper Lee",
    "publisher": "HarperCollins",
    "publicationYear": 1960,
    "categoryName": "Fiction",
    "description": "A small-town lawyer defends an unjustly accused man in Depression-era Alabama."
  },
  {
    "title": "1984",
    "author": "George Orwell",
    "publisher": "Secker & Warburg",
    "publicationYear": 1949,
    "categoryName": "Fiction",
    "description": "A dystopian novel about totalitarianism, surveillance, and the control of truth."
  },
  {
    "title": "The Great Gatsby",
    "author": "F. Scott Fitzgerald",
    "publisher": "Scribner",
    "publicationYear": 1925,
    "categoryName": "Fiction",
    "description": "A mysterious millionaire pursues his lost love in Jazz Age New York."
  },
  {
    "title": "Pride and Prejudice",
    "author": "Jane Austen",
    "publisher": "T. Egerton",
    "publicationYear": 1813,
    "categoryName": "Romance",
    "description": "A witty story of manners, marriage, and misplaced first impressions."
  },
  {
    "title": "The Catcher in the Rye",
    "author": "J. D. Salinger",
    "publisher": "Little, Brown",
    "publicationYear": 1951,
    "categoryName": "Fiction",
    "description": "A teenager wanders New York City after leaving boarding school."
  },
  {
    "title": "Brave New World",
    "author": "Aldous Huxley",
    "publisher": "Chatto & Windus",
    "publicationYear": 1932,
    "categoryName": "Science Fiction",
    "description": "An engineered future society where stability is bought with pleasure and conformity."
  },
  {
    "title": "Dune",
    "author": "Frank Herbert",
    "publisher": "Chilton Books",
    "publicationYear": 1965,
    "categoryName": "Science Fiction",
    "description": "Noble families vie for control of a desert planet and its precious spice."
  },
  {
    "title": "Foundation",
    "author": "Isaac Asimov",
    "publisher": "Gnome Press",
    "publicationYear": 1951,
    "categoryName": "Science Fiction",
    "description": "A mathematician works to shorten the coming dark age of galactic civilization."
  },
  {
    "title": "The Left Hand of Darkness",
    "author": "Ursula K. Le Guin",
    "publisher": "Ace Books",
    "publicationYear": 1969,
    "categoryName": "Science Fiction",
    "description": "An envoy navigates politics and loyalty on a world without fixed gender."
  },
  {
    "title": "Neuromancer",
    "author": "William Gibson",
    "publisher": "Ace Books",
    "publicationYear": 1984,
    "categoryName": "Science Fiction",
    "description": "A washed-up hacker is hired for one last job inside cyberspace."
  },
  {
    "title": "The Hobbit",
    "author": "J. R. R. Tolkien",
    "publisher": "George Allen & Unwin",
    "publicationYear": 1937,
    "categoryName": "Fantasy",
    "description": "A comfort-loving hobbit joins a dragon-hunting quest across Middle-earth."
  },
  {
    "title": "A Game of Thrones",
    "author": "George R. R. Martin",
    "publisher": "Bantam Books",
    "publicationYear": 1996,
    "categoryName": "Fantasy",
    "description": "Rival houses struggle for a frozen throne while an ancient winter approaches."
  },
  {
    "title": "The Name of the Wind",
    "author": "Patrick Rothfuss",
    "publisher": "DAW Books",
    "publicationYear": 2007,
    "categoryName": "Fantasy",
    "description": "A legendary young wizard recounts his rise from orphaned street child to archmage."
  },
  {
    "title": "Mistborn: The Final Empire",
    "author": "Brandon Sanderson",
    "publisher": "Tor Books",
    "publicationYear": 2006,
    "categoryName": "Fantasy",
    "description": "A street thief joins a heist to overthrow an immortal emperor."
  },
  {
    "title": "The Fellowship of the Ring",
    "author": "J. R. R. Tolkien",
    "publisher": "George Allen & Unwin",
    "publicationYear": 1954,
    "categoryName": "Fantasy",
    "description": "A fellowship sets out to destroy a ring of terrible power."
  },
  {
    "title": "The Girl with the Dragon Tattoo",
    "author": "Stieg Larsson",
    "publisher": "Norstedts",
    "publicationYear": 2005,
    "categoryName": "Mystery & Thriller",
    "description": "A journalist and a hacker investigate a decades-old disappearance."
  },
  {
    "title": "Gone Girl",
    "author": "Gillian Flynn",
    "publisher": "Crown Publishing",
    "publicationYear": 2012,
    "categoryName": "Mystery & Thriller",
    "description": "A wife vanishes on her anniversary and suspicion falls on her husband."
  },
  {
    "title": "The Da Vinci Code",
    "author": "Dan Brown",
    "publisher": "Doubleday",
    "publicationYear": 2003,
    "categoryName": "Mystery & Thriller",
    "description": "A symbologist races through Europe following clues hidden in art and scripture."
  },
  {
    "title": "Murder on the Orient Express",
    "author": "Agatha Christie",
    "publisher": "Collins Crime Club",
    "publicationYear": 1934,
    "categoryName": "Mystery & Thriller",
    "description": "A detective must solve a locked-room murder on a snowbound train."
  },
  {
    "title": "The Big Sleep",
    "author": "Raymond Chandler",
    "publisher": "Alfred A. Knopf",
    "publicationYear": 1939,
    "categoryName": "Mystery & Thriller",
    "description": "A private eye is drawn into a blackmail plot across sunny, corrupt Los Angeles."
  },
  {
    "title": "Sapiens: A Brief History of Humankind",
    "author": "Yuval Noah Harari",
    "publisher": "Harper",
    "publicationYear": 2011,
    "categoryName": "History",
    "description": "A sweeping account of how Homo sapiens came to dominate the planet."
  },
  {
    "title": "Guns, Germs, and Steel",
    "author": "Jared J. Diamond",
    "publisher": "W. W. Norton",
    "publicationYear": 1997,
    "categoryName": "History",
    "description": "An explanation of how geography shaped the fates of human societies."
  },
  {
    "title": "The Silk Roads",
    "author": "Peter Frankopan",
    "publisher": "Bloomsbury",
    "publicationYear": 2015,
    "categoryName": "History",
    "description": "A history of the world centered on the crossroads of Asia."
  },
  {
    "title": "SPQR: A History of Ancient Rome",
    "author": "Mary Beard",
    "publisher": "Profile Books",
    "publicationYear": 2015,
    "categoryName": "History",
    "description": "A lively history of Rome from its foundation to the empire."
  },
  {
    "title": "A Brief History of Time",
    "author": "Stephen Hawking",
    "publisher": "Bantam Books",
    "publicationYear": 1988,
    "categoryName": "Science & Technology",
    "description": "Black holes, time, and the origin of the universe for general readers."
  },
  {
    "title": "The Selfish Gene",
    "author": "Richard Dawkins",
    "publisher": "Oxford University Press",
    "publicationYear": 1976,
    "categoryName": "Science & Technology",
    "description": "Evolution seen from the perspective of the gene."
  },
  {
    "title": "Cosmos",
    "author": "Carl Sagan",
    "publisher": "Random House",
    "publicationYear": 1980,
    "categoryName": "Science & Technology",
    "description": "A journey through space, time, and the history of scientific discovery."
  },
  {
    "title": "The Gene: An Intimate History",
    "author": "Siddhartha Mukherjee",
    "publisher": "Scribner",
    "publicationYear": 2016,
    "categoryName": "Science & Technology",
    "description": "The story of the gene and the science of inheritance."
  },
  {
    "title": "Clean Code",
    "author": "Robert C. Martin",
    "publisher": "Prentice Hall",
    "publicationYear": 2008,
    "categoryName": "Computers & Programming",
    "description": "A handbook of agile software craftsmanship and readable code."
  },
  {
    "title": "The Pragmatic Programmer",
    "author": "Andrew Hunt and David Thomas",
    "publisher": "Addison-Wesley",
    "publicationYear": 1999,
    "categoryName": "Computers & Programming",
    "description": "Timeless habits and techniques for better software development."
  },
  {
    "title": "Design Patterns",
    "author": "Erich Gamma, Richard Helm, Ralph Johnson, John Vlissides",
    "publisher": "Addison-Wesley",
    "publicationYear": 1994,
    "categoryName": "Computers & Programming",
    "description": "Reusable solutions to common object-oriented design problems."
  },
  {
    "title": "Refactoring",
    "author": "Martin Fowler",
    "publisher": "Addison-Wesley",
    "publicationYear": 1999,
    "categoryName": "Computers & Programming",
    "description": "Improving the design of existing code through small, safe transformations."
  },
  {
    "title": "Code Complete",
    "author": "Steve McConnell",
    "publisher": "Microsoft Press",
    "publicationYear": 2004,
    "categoryName": "Computers & Programming",
    "description": "A practical guide to software construction and engineering discipline."
  },
  {
    "title": "The Mythical Man-Month",
    "author": "Frederick P. Brooks Jr.",
    "publisher": "Addison-Wesley",
    "publicationYear": 1975,
    "categoryName": "Computers & Programming",
    "description": "Essays on software project management and why adding people late does not help."
  },
  {
    "title": "Thinking, Fast and Slow",
    "author": "Daniel Kahneman",
    "publisher": "Farrar, Straus and Giroux",
    "publicationYear": 2011,
    "categoryName": "Self-Help",
    "description": "The two systems that drive how we think and decide."
  },
  {
    "title": "Atomic Habits",
    "author": "James Clear",
    "publisher": "Avery",
    "publicationYear": 2018,
    "categoryName": "Self-Help",
    "description": "Small changes that compound into remarkable results over time."
  },
  {
    "title": "Deep Work",
    "author": "Cal Newport",
    "publisher": "Grand Central Publishing",
    "publicationYear": 2016,
    "categoryName": "Self-Help",
    "description": "Rules for focused success in a distracted world."
  },
  {
    "title": "The 7 Habits of Highly Effective People",
    "author": "Stephen R. Covey",
    "publisher": "Free Press",
    "publicationYear": 1989,
    "categoryName": "Self-Help",
    "description": "A principle-centered approach to personal and professional effectiveness."
  },
  {
    "title": "Good to Great",
    "author": "Jim Collins",
    "publisher": "HarperBusiness",
    "publicationYear": 2001,
    "categoryName": "Business & Economics",
    "description": "What separates companies that make the leap to enduring performance."
  },
  {
    "title": "The Lean Startup",
    "author": "Eric Ries",
    "publisher": "Crown Business",
    "publicationYear": 2011,
    "categoryName": "Business & Economics",
    "description": "Build products customers want through rapid experimentation."
  },
  {
    "title": "Thinking in Systems",
    "author": "Donella H. Meadows",
    "publisher": "Chelsea Green",
    "publicationYear": 2008,
    "categoryName": "Business & Economics",
    "description": "A primer on systems thinking and leverage points."
  },
  {
    "title": "The Intelligent Investor",
    "author": "Benjamin Graham",
    "publisher": "Harper & Brothers",
    "publicationYear": 1949,
    "categoryName": "Business & Economics",
    "description": "The classic value-investing guide to markets and margin of safety."
  },
  {
    "title": "Steve Jobs",
    "author": "Walter Isaacson",
    "publisher": "Simon & Schuster",
    "publicationYear": 2011,
    "categoryName": "Biography",
    "description": "The biography of the co-founder of Apple, based on extensive interviews."
  },
  {
    "title": "Einstein: His Life and Universe",
    "author": "Walter Isaacson",
    "publisher": "Simon & Schuster",
    "publicationYear": 2007,
    "categoryName": "Biography",
    "description": "The life of Albert Einstein and the making of modern physics."
  },
  {
    "title": "The Diary of a Young Girl",
    "author": "Anne Frank",
    "publisher": "Contact Publishing",
    "publicationYear": 1947,
    "categoryName": "Biography",
    "description": "The wartime diary written while in hiding in Amsterdam."
  },
  {
    "title": "Long Walk to Freedom",
    "author": "Nelson Mandela",
    "publisher": "Little, Brown",
    "publicationYear": 1994,
    "categoryName": "Biography",
    "description": "The autobiography of the anti-apartheid leader and president."
  },
  {
    "title": "Charlotte's Web",
    "author": "E. B. White",
    "publisher": "Harper & Brothers",
    "publicationYear": 1952,
    "categoryName": "Children's Literature",
    "description": "A spider saves her pig friend from the barnyard with words in her web."
  },
  {
    "title": "Matilda",
    "author": "Roald Dahl",
    "publisher": "Jonathan Cape",
    "publicationYear": 1988,
    "categoryName": "Children's Literature",
    "description": "A gifted girl outwits her dreadful headmistress and family."
  },
  {
    "title": "Where the Wild Things Are",
    "author": "Maurice Sendak",
    "publisher": "Harper & Row",
    "publicationYear": 1963,
    "categoryName": "Children's Literature",
    "description": "A boy sails to an island of wild creatures and back home for supper."
  },
  {
    "title": "The Phantom Tollbooth",
    "author": "Norton Juster",
    "publisher": "Random House",
    "publicationYear": 1961,
    "categoryName": "Children's Literature",
    "description": "A bored boy drives through a tollbooth into a land of wordplay and numbers."
  }
]

export const SPECIAL_COPIES = [
  {
    "bookNumber": 7,
    "copyNumber": 2,
    "status": "RESERVED"
  },
  {
    "bookNumber": 29,
    "copyNumber": 2,
    "status": "RESERVED"
  },
  {
    "bookNumber": 20,
    "copyNumber": 2,
    "status": "MAINTENANCE"
  },
  {
    "bookNumber": 42,
    "copyNumber": 3,
    "status": "MAINTENANCE"
  },
  {
    "bookNumber": 48,
    "copyNumber": 4,
    "status": "MAINTENANCE"
  },
  {
    "bookNumber": 6,
    "copyNumber": 3,
    "status": "MAINTENANCE"
  },
  {
    "bookNumber": 34,
    "copyNumber": 3,
    "status": "LOST"
  },
  {
    "bookNumber": 45,
    "copyNumber": 2,
    "status": "LOST"
  },
  {
    "bookNumber": 28,
    "copyNumber": 5,
    "status": "LOST"
  }
]

export const LOANS = [
  {
    "memberEmail": "demo.member01@example.com",
    "bookNumber": 7,
    "copyNumber": 1,
    "kind": "ACTIVE",
    "fineStatus": null
  },
  {
    "memberEmail": "demo.member02@example.com",
    "bookNumber": 29,
    "copyNumber": 1,
    "kind": "ACTIVE",
    "fineStatus": null
  },
  {
    "memberEmail": "demo.member03@example.com",
    "bookNumber": 1,
    "copyNumber": 1,
    "kind": "ACTIVE",
    "fineStatus": null
  },
  {
    "memberEmail": "demo.member04@example.com",
    "bookNumber": 11,
    "copyNumber": 1,
    "kind": "ACTIVE",
    "fineStatus": null
  },
  {
    "memberEmail": "demo.member05@example.com",
    "bookNumber": 35,
    "copyNumber": 2,
    "kind": "ACTIVE",
    "fineStatus": null
  },
  {
    "memberEmail": "demo.member06@example.com",
    "bookNumber": 16,
    "copyNumber": 1,
    "kind": "ACTIVE",
    "fineStatus": null
  },
  {
    "memberEmail": "demo.member07@example.com",
    "bookNumber": 47,
    "copyNumber": 1,
    "kind": "ACTIVE",
    "fineStatus": null
  },
  {
    "memberEmail": "demo.member08@example.com",
    "bookNumber": 21,
    "copyNumber": 1,
    "kind": "ACTIVE",
    "fineStatus": null
  },
  {
    "memberEmail": "demo.member09@example.com",
    "bookNumber": 30,
    "copyNumber": 1,
    "kind": "ACTIVE",
    "fineStatus": null
  },
  {
    "memberEmail": "demo.member10@example.com",
    "bookNumber": 40,
    "copyNumber": 1,
    "kind": "ACTIVE",
    "fineStatus": null
  },
  {
    "memberEmail": "demo.member01@example.com",
    "bookNumber": 12,
    "copyNumber": 1,
    "kind": "ACTIVE_OVERDUE",
    "fineStatus": null
  },
  {
    "memberEmail": "demo.member02@example.com",
    "bookNumber": 36,
    "copyNumber": 1,
    "kind": "ACTIVE_OVERDUE",
    "fineStatus": null
  },
  {
    "memberEmail": "demo.member04@example.com",
    "bookNumber": 8,
    "copyNumber": 2,
    "kind": "ACTIVE_OVERDUE",
    "fineStatus": null
  },
  {
    "memberEmail": "demo.member06@example.com",
    "bookNumber": 19,
    "copyNumber": 1,
    "kind": "ACTIVE_OVERDUE",
    "fineStatus": null
  },
  {
    "memberEmail": "demo.member09@example.com",
    "bookNumber": 33,
    "copyNumber": 2,
    "kind": "ACTIVE_OVERDUE",
    "fineStatus": null
  },
  {
    "memberEmail": "demo.member11@example.com",
    "bookNumber": 43,
    "copyNumber": 1,
    "kind": "ACTIVE_OVERDUE",
    "fineStatus": null
  },
  {
    "memberEmail": "demo.member01@example.com",
    "bookNumber": 2,
    "copyNumber": 1,
    "kind": "RETURNED_ON_TIME",
    "fineStatus": null
  },
  {
    "memberEmail": "demo.member02@example.com",
    "bookNumber": 4,
    "copyNumber": 1,
    "kind": "RETURNED_ON_TIME",
    "fineStatus": null
  },
  {
    "memberEmail": "demo.member03@example.com",
    "bookNumber": 13,
    "copyNumber": 1,
    "kind": "RETURNED_ON_TIME",
    "fineStatus": null
  },
  {
    "memberEmail": "demo.member03@example.com",
    "bookNumber": 25,
    "copyNumber": 1,
    "kind": "RETURNED_ON_TIME",
    "fineStatus": null
  },
  {
    "memberEmail": "demo.member05@example.com",
    "bookNumber": 22,
    "copyNumber": 1,
    "kind": "RETURNED_ON_TIME",
    "fineStatus": null
  },
  {
    "memberEmail": "demo.member05@example.com",
    "bookNumber": 31,
    "copyNumber": 1,
    "kind": "RETURNED_ON_TIME",
    "fineStatus": null
  },
  {
    "memberEmail": "demo.member06@example.com",
    "bookNumber": 48,
    "copyNumber": 1,
    "kind": "RETURNED_ON_TIME",
    "fineStatus": null
  },
  {
    "memberEmail": "demo.member07@example.com",
    "bookNumber": 9,
    "copyNumber": 1,
    "kind": "RETURNED_ON_TIME",
    "fineStatus": null
  },
  {
    "memberEmail": "demo.member08@example.com",
    "bookNumber": 39,
    "copyNumber": 1,
    "kind": "RETURNED_ON_TIME",
    "fineStatus": null
  },
  {
    "memberEmail": "demo.member08@example.com",
    "bookNumber": 45,
    "copyNumber": 1,
    "kind": "RETURNED_ON_TIME",
    "fineStatus": null
  },
  {
    "memberEmail": "demo.member10@example.com",
    "bookNumber": 41,
    "copyNumber": 1,
    "kind": "RETURNED_ON_TIME",
    "fineStatus": null
  },
  {
    "memberEmail": "demo.member11@example.com",
    "bookNumber": 15,
    "copyNumber": 1,
    "kind": "RETURNED_ON_TIME",
    "fineStatus": null
  },
  {
    "memberEmail": "demo.member12@example.com",
    "bookNumber": 50,
    "copyNumber": 1,
    "kind": "RETURNED_ON_TIME",
    "fineStatus": null
  },
  {
    "memberEmail": "demo.member12@example.com",
    "bookNumber": 17,
    "copyNumber": 1,
    "kind": "RETURNED_ON_TIME",
    "fineStatus": null
  },
  {
    "memberEmail": "demo.member02@example.com",
    "bookNumber": 6,
    "copyNumber": 1,
    "kind": "RETURNED_LATE",
    "fineStatus": "UNPAID"
  },
  {
    "memberEmail": "demo.member03@example.com",
    "bookNumber": 14,
    "copyNumber": 1,
    "kind": "RETURNED_LATE",
    "fineStatus": "PAID"
  },
  {
    "memberEmail": "demo.member04@example.com",
    "bookNumber": 23,
    "copyNumber": 1,
    "kind": "RETURNED_LATE",
    "fineStatus": "WAIVED"
  },
  {
    "memberEmail": "demo.member05@example.com",
    "bookNumber": 37,
    "copyNumber": 1,
    "kind": "RETURNED_LATE",
    "fineStatus": "UNPAID"
  },
  {
    "memberEmail": "demo.member07@example.com",
    "bookNumber": 10,
    "copyNumber": 1,
    "kind": "RETURNED_LATE",
    "fineStatus": "PAID"
  },
  {
    "memberEmail": "demo.member09@example.com",
    "bookNumber": 34,
    "copyNumber": 1,
    "kind": "RETURNED_LATE",
    "fineStatus": "UNPAID"
  },
  {
    "memberEmail": "demo.member10@example.com",
    "bookNumber": 46,
    "copyNumber": 1,
    "kind": "RETURNED_LATE",
    "fineStatus": "WAIVED"
  },
  {
    "memberEmail": "demo.member11@example.com",
    "bookNumber": 44,
    "copyNumber": 2,
    "kind": "RETURNED_LATE",
    "fineStatus": "PAID"
  },
  {
    "memberEmail": "demo.member12@example.com",
    "bookNumber": 26,
    "copyNumber": 1,
    "kind": "RETURNED_LATE",
    "fineStatus": "UNPAID"
  },
  {
    "memberEmail": "demo.member01@example.com",
    "bookNumber": 32,
    "copyNumber": 2,
    "kind": "RETURNED_LATE",
    "fineStatus": "PAID"
  }
]

export const RESERVATIONS = [
  {
    "memberEmail": "demo.member01@example.com",
    "bookNumber": 3,
    "kind": "FULFILLED"
  },
  {
    "memberEmail": "demo.member02@example.com",
    "bookNumber": 15,
    "kind": "CANCELLED"
  },
  {
    "memberEmail": "demo.member03@example.com",
    "bookNumber": 27,
    "kind": "FULFILLED"
  },
  {
    "memberEmail": "demo.member04@example.com",
    "bookNumber": 18,
    "kind": "CANCELLED"
  },
  {
    "memberEmail": "demo.member05@example.com",
    "bookNumber": 44,
    "kind": "FULFILLED"
  },
  {
    "memberEmail": "demo.member06@example.com",
    "bookNumber": 49,
    "kind": "CANCELLED"
  },
  {
    "memberEmail": "demo.member07@example.com",
    "bookNumber": 24,
    "kind": "FULFILLED"
  },
  {
    "memberEmail": "demo.member08@example.com",
    "bookNumber": 42,
    "kind": "CANCELLED"
  },
  {
    "memberEmail": "demo.member09@example.com",
    "bookNumber": 38,
    "kind": "FULFILLED"
  },
  {
    "memberEmail": "demo.member10@example.com",
    "bookNumber": 20,
    "kind": "CANCELLED"
  },
  {
    "memberEmail": "demo.member11@example.com",
    "bookNumber": 48,
    "kind": "FULFILLED"
  },
  {
    "memberEmail": "demo.member12@example.com",
    "bookNumber": 6,
    "kind": "CANCELLED"
  },
  {
    "memberEmail": "demo.member03@example.com",
    "bookNumber": 7,
    "kind": "WAITING_EXPIRED"
  },
  {
    "memberEmail": "demo.member06@example.com",
    "bookNumber": 11,
    "kind": "WAITING_EXPIRED"
  },
  {
    "memberEmail": "demo.member09@example.com",
    "bookNumber": 45,
    "kind": "WAITING_EXPIRED"
  },
  {
    "memberEmail": "demo.member01@example.com",
    "bookNumber": 39,
    "kind": "WAITING"
  },
  {
    "memberEmail": "demo.member04@example.com",
    "bookNumber": 1,
    "kind": "WAITING"
  },
  {
    "memberEmail": "demo.member05@example.com",
    "bookNumber": 7,
    "kind": "WAITING"
  },
  {
    "memberEmail": "demo.member08@example.com",
    "bookNumber": 7,
    "kind": "WAITING"
  },
  {
    "memberEmail": "demo.member10@example.com",
    "bookNumber": 7,
    "kind": "READY_FOR_PICKUP"
  },
  {
    "memberEmail": "demo.member02@example.com",
    "bookNumber": 11,
    "kind": "WAITING"
  },
  {
    "memberEmail": "demo.member09@example.com",
    "bookNumber": 11,
    "kind": "WAITING"
  },
  {
    "memberEmail": "demo.member03@example.com",
    "bookNumber": 29,
    "kind": "READY_FOR_PICKUP"
  },
  {
    "memberEmail": "demo.member07@example.com",
    "bookNumber": 43,
    "kind": "WAITING"
  }
]

export const BOOK_REQUESTS = [
  {
    "memberEmail": "demo.member01@example.com",
    "bookNumber": 5,
    "kind": "PENDING",
    "decisionNote": null
  },
  {
    "memberEmail": "demo.member02@example.com",
    "bookNumber": 24,
    "kind": "PENDING",
    "decisionNote": null
  },
  {
    "memberEmail": "demo.member03@example.com",
    "bookNumber": 27,
    "kind": "PENDING",
    "decisionNote": null
  },
  {
    "memberEmail": "demo.member04@example.com",
    "bookNumber": 38,
    "kind": "PENDING",
    "decisionNote": null
  },
  {
    "memberEmail": "demo.member05@example.com",
    "bookNumber": 49,
    "kind": "PENDING",
    "decisionNote": null
  },
  {
    "memberEmail": "demo.member06@example.com",
    "bookNumber": 3,
    "kind": "PENDING",
    "decisionNote": null
  },
  {
    "memberEmail": "demo.member07@example.com",
    "bookNumber": 13,
    "kind": "PENDING",
    "decisionNote": null
  },
  {
    "memberEmail": "demo.member03@example.com",
    "bookNumber": 25,
    "kind": "APPROVED",
    "decisionNote": null
  },
  {
    "memberEmail": "demo.member01@example.com",
    "bookNumber": 2,
    "kind": "APPROVED",
    "decisionNote": null
  },
  {
    "memberEmail": "demo.member10@example.com",
    "bookNumber": 41,
    "kind": "APPROVED",
    "decisionNote": null
  },
  {
    "memberEmail": "demo.member09@example.com",
    "bookNumber": 45,
    "kind": "REJECTED",
    "decisionNote": "All copies are currently on loan; please try again later."
  },
  {
    "memberEmail": "demo.member11@example.com",
    "bookNumber": 28,
    "kind": "REJECTED",
    "decisionNote": "This title is already available on the shelf - no request needed."
  },
  {
    "memberEmail": "demo.member12@example.com",
    "bookNumber": 31,
    "kind": "REJECTED",
    "decisionNote": "The title is being replaced; a new edition is expected soon."
  }
]
