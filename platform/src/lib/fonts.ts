import { DM_Sans, Inter, Lato, Manrope, Montserrat, Nunito, Poppins } from "next/font/google";

// The fonts a workspace can choose. Downloaded when the app is built and served from our own
// site, so nothing loads from Google. A browser only fetches the one a workspace uses.
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const poppins = Poppins({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-poppins", display: "swap" });
const montserrat = Montserrat({ subsets: ["latin"], variable: "--font-montserrat", display: "swap" });
const dmSans = DM_Sans({ subsets: ["latin"], variable: "--font-dm-sans", display: "swap" });
const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope", display: "swap" });
const nunito = Nunito({ subsets: ["latin"], variable: "--font-nunito", display: "swap" });
const lato = Lato({ subsets: ["latin"], weight: ["400", "700"], variable: "--font-lato", display: "swap" });

/** Class names that define every choosable font's variable. */
export const fontVariables = [inter, poppins, montserrat, dmSans, manrope, nunito, lato].map((f) => f.variable).join(" ");
