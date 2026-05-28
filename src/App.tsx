/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { motion, AnimatePresence } from "motion/react";
import {
  MapPin,
  Calendar,
  Clock,
  Star,
  ChevronRight,
  Menu,
  X,
  Instagram,
  Facebook,
  Twitter,
  Search,
  ArrowRight,
} from "lucide-react";
import { useState, useEffect } from "react";

const TOURS = [
  {
    id: 1,
    title: "Museum Island Express",
    description: "Skip the line at Berlin's most famous museums and discover 6,000 years of history.",
    price: 29,
    duration: "3 Hours",
    rating: 4.9,
    reviews: 128,
    image: "https://images.unsplash.com/photo-1560969184-10fe8719e047?auto=format&fit=crop&w=800&q=80",
    tag: "Bestseller"
  },
  {
    id: 2,
    title: "Underground Bunker Tour",
    description: "Explore the dark history beneath the city streets in authentic WWII air-raid shelters.",
    price: 18,
    duration: "90 Mins",
    rating: 4.8,
    reviews: 245,
    image: "https://images.unsplash.com/photo-1634152962476-4b8a00e1915c?auto=format&fit=crop&w=800&q=80",
    tag: "Historical"
  },
  {
    id: 3,
    title: "Berlin Wall Bike Tour",
    description: "A scenic ride along the former border, visiting Checkpoint Charlie and East Side Gallery.",
    price: 35,
    duration: "4 Hours",
    rating: 4.7,
    reviews: 89,
    image: "https://images.unsplash.com/photo-1528728329032-2972f65dfb3f?auto=format&fit=crop&w=800&q=80",
    tag: "Active"
  },
  {
    id: 4,
    title: "Street Art & Graffiti Workshop",
    description: "Learn the techniques from local artists and create your own masterpiece on a canvas.",
    price: 45,
    duration: "2.5 Hours",
    rating: 5.0,
    reviews: 56,
    image: "https://images.unsplash.com/photo-1513151233558-d860c5398176?auto=format&fit=crop&w=800&q=80",
    tag: "Creative"
  }
];

type BookingkitEvent = {
  id: string | number;
  title?: string;
  name?: string;
};

type BookingkitDate = {
  event_id: string | number;
  capacity?: number;
  booked?: number;
  available_slots?: number;
  start?: string;
};

type AvailabilityBadge = {
  label: string;
  tone: "red" | "amber" | "gray";
  soldOut?: boolean;
};

const BOOKINGKIT_TOKEN_CACHE_KEY = "bookingkit_access_token_cache";

let pendingAccessTokenRequest: Promise<string> | null = null;

function getCachedAccessToken() {
  const cached = sessionStorage.getItem(BOOKINGKIT_TOKEN_CACHE_KEY);

  if (!cached) {
    return null;
  }

  try {
    const parsed = JSON.parse(cached) as {
      token: string;
      expiresAt: number;
    };

    if (parsed.token && parsed.expiresAt > Date.now()) {
      return parsed.token;
    }

    sessionStorage.removeItem(BOOKINGKIT_TOKEN_CACHE_KEY);
    return null;
  } catch {
    sessionStorage.removeItem(BOOKINGKIT_TOKEN_CACHE_KEY);
    return null;
  }
}

function cacheAccessToken(token: string, expiresIn: number) {
  sessionStorage.setItem(
    BOOKINGKIT_TOKEN_CACHE_KEY,
    JSON.stringify({
      token,
      expiresAt: Date.now() + Math.max(expiresIn - 60, 60) * 1000,
    })
  );
}

const badgeStyles: Record<AvailabilityBadge["tone"], string> = {
  red: "bg-red-600 text-white",
  amber: "bg-amber-500 text-white",
  gray: "bg-brand-ink/70 text-white",
};

function extractArray<T>(payload: unknown, key: string): T[] {
  if (Array.isArray(payload)) {
    return payload as T[];
  }

  if (
    payload &&
    typeof payload === "object" &&
    key in payload &&
    Array.isArray((payload as Record<string, unknown>)[key])
  ) {
    return (payload as Record<string, T[]>)[key];
  }

  if (
    payload &&
    typeof payload === "object" &&
    "data" in payload &&
    Array.isArray((payload as Record<string, unknown>).data)
  ) {
    return (payload as Record<string, T[]>).data;
  }

  return [];
}

function formatDate(date: Date) {
  return date.toISOString().split("T")[0];
}

function calculateAvailabilityBadge(dates: BookingkitDate[]): AvailabilityBadge | null {
  if (dates.length === 0) {
    return { label: "Sold out", tone: "gray", soldOut: true };
  }

  const totalAvailable = dates.reduce(
    (sum, date) => sum + Number(date.available_slots ?? 0),
    0
  );

  if (totalAvailable <= 0) {
    return { label: "Sold out", tone: "gray", soldOut: true };
  }

  if (totalAvailable < 5) {
    return { label: `Only ${totalAvailable} spots left`, tone: "red" };
  }

  const hasCapacityData = dates.some(
    (date) => date.capacity !== undefined && date.booked !== undefined
  );

  if (!hasCapacityData) {
    return null;
  }

  const totalCapacity = dates.reduce((sum, date) => sum + Number(date.capacity ?? 0), 0);
  const totalBooked = dates.reduce((sum, date) => sum + Number(date.booked ?? 0), 0);

  if (totalCapacity <= 0) {
    return null;
  }

  const occupancy = totalBooked / totalCapacity;

  if (occupancy >= 0.8) {
    return { label: "Almost full", tone: "red" };
  }

  if (occupancy >= 0.5) {
    return { label: "Selling fast", tone: "amber" };
  }

  return null;
}

function findMatchingTour(event: BookingkitEvent) {
  const eventTitle = (event.title ?? event.name ?? "").toLowerCase();

  const titleMatch = TOURS.find((tour) => {
    const tourTitle = tour.title.toLowerCase();

    return eventTitle.includes(tourTitle) || tourTitle.includes(eventTitle);
  });

  return titleMatch ?? TOURS[0];
}

async function getBookingkitAccessToken() {
  const cachedToken = getCachedAccessToken();

  if (cachedToken) {
    return cachedToken;
  }

  if (pendingAccessTokenRequest) {
    return pendingAccessTokenRequest;
  }

  pendingAccessTokenRequest = (async () => {
    const clientId = import.meta.env.VITE_BOOKINGKIT_CLIENT_ID;
    const clientSecret = import.meta.env.VITE_BOOKINGKIT_CLIENT_SECRET;
    const oauthUrl = import.meta.env.VITE_BOOKINGKIT_OAUTH_URL;

    if (!clientId || !clientSecret || !oauthUrl) {
      throw new Error("Missing bookingkit API credentials");
    }

    const response = await fetch(oauthUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        client_id: clientId,
        client_secret: clientSecret,
      }),
    });

    if (!response.ok) {
      throw new Error(`OAuth request failed with status ${response.status}`);
    }

    const data = await response.json();
    const accessToken = data.access_token;
    const expiresIn = Number(data.expires_in ?? 3600);

    if (!accessToken) {
      throw new Error("OAuth response did not include an access token");
    }

    cacheAccessToken(accessToken, expiresIn);

    return accessToken;

  })();

  try {
    return await pendingAccessTokenRequest;
  } finally {
    pendingAccessTokenRequest = null;
  }
}

export default function App() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [widgetStatus, setWidgetStatus] = useState<"loading" | "ready" | "error">("loading");
  const [availabilityBadges, setAvailabilityBadges] = useState<Record<number, AvailabilityBadge>>({});
  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 50);
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    const scriptSrc =
      "https://e4f3731ff5f897d8041de92c673fc021.widget-sandbox.bookingkit.net/bkscript/a3eaf40ba1e10a325057e1c093a33348/";

    const existingScript = document.querySelector(`script[src="${scriptSrc}"]`);

    if (existingScript) {
      setWidgetStatus("ready");
      return;
    }

    const script = document.createElement("script");
    script.src = scriptSrc;
    script.async = true;

    script.onload = () => {
      setWidgetStatus("ready");
    };

    script.onerror = () => {
      setWidgetStatus("error");
    };

    document.body.appendChild(script);

    return () => {
      script.remove();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadAvailabilityBadges() {
      try {
        const apiBase = import.meta.env.VITE_BOOKINGKIT_API_BASE;

        if (!apiBase) {
          return;
        }

        const accessToken = await getBookingkitAccessToken();

        const eventsResponse = await fetch(`${apiBase.replace(/\/$/, "")}/events`, {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        });

        if (!eventsResponse.ok) {
          throw new Error(`Events request failed with status ${eventsResponse.status}`);
        }

        const eventsPayload = await eventsResponse.json();
        const events = extractArray<BookingkitEvent>(eventsPayload, "events");

        if (events.length === 0) {
          return;
        }

        const today = new Date();
        const endDate = new Date(today);
        endDate.setDate(today.getDate() + 10);

        const datesUrl = new URL(`${apiBase.replace(/\/$/, "")}/dates`);
        datesUrl.searchParams.set("available_from", formatDate(today));
        datesUrl.searchParams.set("end_date", formatDate(endDate));

        const datesResponse = await fetch(datesUrl.toString(), {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        });

        if (!datesResponse.ok) {
          throw new Error(`Dates request failed with status ${datesResponse.status}`);
        }

        const datesPayload = await datesResponse.json();
        const dates = extractArray<BookingkitDate>(datesPayload, "dates");

        if (dates.length === 0) {
          const badge = calculateAvailabilityBadge([]);

          if (!cancelled && badge) {
            const primaryTour = TOURS[0];

            setAvailabilityBadges({
              [primaryTour.id]: badge,
            });
          }

          return;
        }

        const activeEvent = events.find((event) =>
          dates.some((date) => String(date.event_id) === String(event.id))
        );

        if (!activeEvent) {
          return;
        }

        const eventDates = dates.filter(
          (date) => String(date.event_id) === String(activeEvent.id)
        );

        const badge = calculateAvailabilityBadge(eventDates);

        if (!cancelled && badge) {
          const matchedTour = findMatchingTour(activeEvent);

          setAvailabilityBadges({
            [matchedTour.id]: badge,
          });
        }
      } catch (error) {
        console.warn("Could not load bookingkit availability badges", error);
      }
    }

    loadAvailabilityBadges();

    return () => {
      cancelled = true;
    };
  }, []);

  const scrollToBooking = () => {
    document.getElementById('booking-section')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Navigation */}
      <nav className={`fixed top-0 w-full z-50 transition-all duration-300 ${scrolled ? "bg-brand-cream/90 backdrop-blur-md py-4 shadow-sm" : "bg-transparent py-6"}`}>
        <div className="max-w-7xl mx-auto px-6 flex justify-between items-center">
          <div className="flex items-center gap-2">
            <span className="text-2xl font-serif font-bold tracking-tight">Adventure Berlin</span>
            <span className="text-xl">🇩🇪</span>
          </div>

          <div className="hidden md:flex items-center gap-8 text-sm font-medium uppercase tracking-widest">
            <a href="#" className="hover:text-brand-olive transition-colors">Tours</a>
            <a href="#" className="hover:text-brand-olive transition-colors">About</a>
            <a href="#" className="hover:text-brand-olive transition-colors">Contact</a>
            <button
              onClick={scrollToBooking}
              className="bg-brand-olive text-white px-6 py-2 rounded-full hover:bg-brand-ink transition-all"
            >
              Book Now
            </button>
          </div>

          <button className="md:hidden" onClick={() => setIsMenuOpen(!isMenuOpen)}>
            {isMenuOpen ? <X /> : <Menu />}
          </button>
        </div>

        {/* Mobile Menu */}
        <AnimatePresence>
          {isMenuOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="md:hidden bg-brand-cream border-b border-brand-ink/10 overflow-hidden"
            >
              <div className="p-6 flex flex-col gap-4 text-center">
                <a href="#" className="text-lg font-serif">Tours</a>
                <a href="#" className="text-lg font-serif">About</a>
                <a href="#" className="text-lg font-serif">Contact</a>
                <button
                  onClick={() => { scrollToBooking(); setIsMenuOpen(false); }}
                  className="bg-brand-olive text-white px-6 py-3 rounded-full"
                >
                  Book Now
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </nav>

      {/* Hero Section */}
      <section className="relative h-[90vh] flex items-center justify-center overflow-hidden">
        <div className="absolute inset-0 z-0">
          <img
            src="https://images.unsplash.com/photo-1560969184-10fe8719e047?auto=format&fit=crop&w=1920&q=80"
            alt="Berlin Skyline"
            className="w-full h-full object-cover brightness-50"
            referrerPolicy="no-referrer"
          />
        </div>

        <div className="relative z-10 max-w-4xl mx-auto px-6 text-center text-white">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8 }}
          >
            <span className="uppercase tracking-[0.3em] text-sm font-medium mb-4 block">Unforgettable Experiences</span>
            <h1 className="text-6xl md:text-8xl font-serif mb-8 leading-tight">Experience Berlin Like a Local</h1>
            <p className="text-xl md:text-2xl font-light mb-10 opacity-90 max-w-2xl mx-auto">
              Discover hidden gems, world-class museums, and the vibrant culture of Germany's capital with our expert guides.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <button
                onClick={scrollToBooking}
                className="bg-white text-brand-ink px-10 py-4 rounded-full font-medium hover:bg-brand-cream transition-all flex items-center justify-center gap-2 group"
              >
                Explore Tours
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </button>
              <button className="border border-white/30 backdrop-blur-sm text-white px-10 py-4 rounded-full font-medium hover:bg-white/10 transition-all">
                Our Story
              </button>
            </div>
          </motion.div>
        </div>

        {/* Scroll Indicator */}
        <motion.div
          animate={{ y: [0, 10, 0] }}
          transition={{ duration: 2, repeat: Infinity }}
          className="absolute bottom-10 left-1/2 -translate-x-1/2 text-white/50"
        >
          <div className="w-px h-12 bg-white/30 mx-auto" />
        </motion.div>
      </section>

      {/* Search/Filter Bar */}
      <div className="max-w-7xl mx-auto w-full px-6 -mt-12 relative z-20">
        <div className="bg-white rounded-3xl shadow-xl p-4 md:p-8 grid grid-cols-1 md:grid-cols-4 gap-6 items-center">
          <div className="flex items-center gap-4 border-b md:border-b-0 md:border-r border-brand-ink/10 pb-4 md:pb-0">
            <Search className="text-brand-olive w-5 h-5" />
            <div className="flex-1">
              <label className="text-[10px] uppercase tracking-widest text-brand-ink/50 font-bold">Search</label>
              <input type="text" placeholder="Where to?" className="w-full bg-transparent outline-none text-sm font-medium" />
            </div>
          </div>
          <div className="flex items-center gap-4 border-b md:border-b-0 md:border-r border-brand-ink/10 pb-4 md:pb-0">
            <Calendar className="text-brand-olive w-5 h-5" />
            <div className="flex-1">
              <label className="text-[10px] uppercase tracking-widest text-brand-ink/50 font-bold">When</label>
              <input type="text" placeholder="Any dates" className="w-full bg-transparent outline-none text-sm font-medium" />
            </div>
          </div>
          <div className="flex items-center gap-4 border-b md:border-b-0 md:border-r border-brand-ink/10 pb-4 md:pb-0">
            <MapPin className="text-brand-olive w-5 h-5" />
            <div className="flex-1">
              <label className="text-[10px] uppercase tracking-widest text-brand-ink/50 font-bold">Category</label>
              <select className="w-full bg-transparent outline-none text-sm font-medium appearance-none">
                <option>All Activities</option>
                <option>Museums</option>
                <option>History</option>
                <option>Art</option>
              </select>
            </div>
          </div>
          <button className="bg-brand-olive text-white w-full py-4 rounded-2xl font-bold hover:bg-brand-ink transition-all shadow-lg shadow-brand-olive/20">
            Find Adventure
          </button>
        </div>
      </div>

      {/* Featured Tours */}
      <section className="py-24 max-w-7xl mx-auto px-6 w-full">
        <div className="flex flex-col md:flex-row justify-between items-end mb-16 gap-6">
          <div className="max-w-xl">
            <span className="text-brand-olive font-medium uppercase tracking-[0.2em] text-xs mb-4 block">
              Handpicked for you
            </span>
            <h2 className="text-4xl md:text-5xl font-serif">
              Our Most Popular Experiences
            </h2>
          </div>

          <button className="text-brand-olive font-bold flex items-center gap-2 group">
            View all 24 tours
            <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
          {TOURS.map((tour, index) => {
            const availabilityBadge = availabilityBadges[tour.id];

            return (
              <motion.div
                key={tour.id}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.1 }}
                viewport={{ once: true }}
                className={`group cursor-pointer transition-opacity ${availabilityBadge?.soldOut ? "opacity-60" : ""}`}
                onClick={scrollToBooking}
              >
                <div className="relative aspect-[4/5] rounded-3xl overflow-hidden mb-6">
                  <img
                    src={tour.image}
                    alt={tour.title}
                    className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110"
                    referrerPolicy="no-referrer"
                  />

                  <div className="absolute top-4 left-4 right-4 flex flex-wrap gap-2">
                    <span className="bg-white/90 backdrop-blur-md text-brand-ink px-4 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest">
                      {tour.tag}
                    </span>

                    {availabilityBadge && (
                      <span
                        className={`${badgeStyles[availabilityBadge.tone]} backdrop-blur-md px-4 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest`}
                      >
                        {availabilityBadge.label}
                      </span>
                    )}
                  </div>

                  <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-6">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        scrollToBooking();
                      }}
                      className="w-full bg-white text-brand-ink py-3 rounded-xl font-bold translate-y-4 group-hover:translate-y-0 transition-transform"
                    >
                      Quick Book
                    </button>
                  </div>
                </div>

                <div className="flex justify-between items-start mb-2">
                  <h3 className="text-xl font-serif font-bold group-hover:text-brand-olive transition-colors">
                    {tour.title}
                  </h3>

                  <div className="flex items-center gap-1 text-sm font-bold">
                    <Star className="w-3 h-3 fill-yellow-400 text-yellow-400" />
                    {tour.rating}
                  </div>
                </div>

                <p className="text-sm text-brand-ink/60 mb-4 line-clamp-2 leading-relaxed">
                  {tour.description}
                </p>

                <div className="flex items-center justify-between pt-4 border-t border-brand-ink/5">
                  <div className="flex items-center gap-4 text-xs text-brand-ink/40 font-medium">
                    <div className="flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {tour.duration}
                    </div>
                  </div>

                  <div className="text-lg font-serif font-bold text-brand-olive">
                    €{tour.price}
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* Booking Section */}
      <section id="booking-section" className="py-24 bg-white">
        <div className="max-w-7xl mx-auto px-6">
          <div className="bg-brand-cream rounded-[3rem] p-8 md:p-16 flex flex-col items-center text-center">
            <span className="text-brand-olive font-medium uppercase tracking-[0.2em] text-xs mb-4 block">Secure your spot</span>
            <h2 className="text-4xl md:text-5xl font-serif mb-6">Ready to Book Your Adventure?</h2>
            <p className="text-brand-ink/60 max-w-2xl mb-12 text-lg">
              Select your preferred tour and dates below. Our booking system is powered by bookingkit for a seamless experience.
            </p>

            {/* Widget Container */}
            <div className="w-full max-w-4xl min-h-[400px]">
              {widgetStatus === "loading" && (
                <div className="w-full min-h-[400px] rounded-3xl bg-white/70 flex items-center justify-center text-brand-ink/60">
                  Loading booking options...
                </div>
              )}

              {widgetStatus === "error" && (
                <div className="w-full min-h-[300px] rounded-3xl bg-white/70 flex items-center justify-center text-center px-6 text-brand-ink/70">
                  The booking widget could not be loaded right now. Please refresh the page or try again later.
                </div>
              )}

              <div
                id="bookingKitContainer"
                data-cw="a3eaf40ba1e10a325057e1c093a33348"
                className={widgetStatus === "error" ? "hidden" : "w-full min-h-[400px]"}
              />
            </div>

            <p className="mt-8 text-xs text-brand-ink/40 font-medium">
              Trusted by 10,000+ travelers every year. Secure payment guaranteed.
            </p>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-brand-ink text-white pt-24 pb-12">
        <div className="max-w-7xl mx-auto px-6">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-12 mb-20">
            <div className="col-span-1 md:col-span-2">
              <div className="flex items-center gap-2 mb-8">
                <span className="text-3xl font-serif font-bold tracking-tight">Adventure Berlin</span>
                <span className="text-2xl">🇩🇪</span>
              </div>
              <p className="text-white/50 max-w-sm mb-8 leading-relaxed">
                We are a team of passionate Berliners dedicated to showing you the true heart of our city. From hidden bunkers to world-class art, we make every tour an adventure.
              </p>
              <div className="flex gap-4">
                <a href="#" className="w-10 h-10 rounded-full border border-white/10 flex items-center justify-center hover:bg-white hover:text-brand-ink transition-all">
                  <Instagram className="w-4 h-4" />
                </a>
                <a href="#" className="w-10 h-10 rounded-full border border-white/10 flex items-center justify-center hover:bg-white hover:text-brand-ink transition-all">
                  <Facebook className="w-4 h-4" />
                </a>
                <a href="#" className="w-10 h-10 rounded-full border border-white/10 flex items-center justify-center hover:bg-white hover:text-brand-ink transition-all">
                  <Twitter className="w-4 h-4" />
                </a>
              </div>
            </div>

            <div>
              <h4 className="font-serif text-xl mb-8">Quick Links</h4>
              <ul className="flex flex-col gap-4 text-white/50 font-medium">
                <li><a href="#" className="hover:text-white transition-colors">Our Tours</a></li>
                <li><a href="#" className="hover:text-white transition-colors">Private Groups</a></li>
                <li><a href="#" className="hover:text-white transition-colors">Gift Vouchers</a></li>
                <li><a href="#" className="hover:text-white transition-colors">FAQ</a></li>
              </ul>
            </div>

            <div>
              <h4 className="font-serif text-xl mb-8">Contact Us</h4>
              <ul className="flex flex-col gap-4 text-white/50 font-medium">
                <li className="flex items-center gap-3">
                  <MapPin className="w-4 h-4 text-brand-olive" />
                  Unter den Linden 1, Berlin
                </li>
                <li className="flex items-center gap-3">
                  <Clock className="w-4 h-4 text-brand-olive" />
                  Mon - Sun: 09:00 - 18:00
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-12 border-t border-white/10 flex flex-col md:flex-row justify-between items-center gap-6 text-xs text-white/30 font-medium uppercase tracking-widest">
            <p>&copy; 2026 Adventure Berlin GmbH. All rights reserved.</p>
            <div className="flex gap-8">
              <a href="#" className="hover:text-white transition-colors">Privacy Policy</a>
              <a href="#" className="hover:text-white transition-colors">Terms of Service</a>
              <a href="#" className="hover:text-white transition-colors">Powered by bookingkit</a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
