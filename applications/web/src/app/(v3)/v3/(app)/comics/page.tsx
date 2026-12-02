import { type Metadata } from "next"

import { withPageAuth } from "@v3/_/server/page-auth-wrapper"

import { ComicsPage } from "./comicsPage"

export const metadata: Metadata = {
  title: "Comics",
}

export default withPageAuth(["bookList"])(() => {
  return <ComicsPage />
})
