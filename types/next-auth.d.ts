import NextAuth, { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      role: "ADMIN" | "REGISTRANT";
      suspended?: boolean;
    } & DefaultSession["user"];
  }

  interface User {
    role: "ADMIN" | "REGISTRANT";
    suspended?: boolean;
  }
}

declare module "@auth/core/jwt" {
  interface JWT {
    role: "ADMIN" | "REGISTRANT";
    suspended?: boolean;
  }
}
