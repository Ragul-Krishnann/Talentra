import { Footer, NavBar } from '../layouts/PublicLayout'

/** Dark rounded header block (nav + optional hero) over the light canvas, then footer. */
export default function PublicPage({ hero, children, wide = true }) {
  return (
    <>
      <div className="rounded-b-[2rem] bg-ink pb-1">
        <NavBar />
        {hero}
      </div>
      <main className={wide ? 'mx-auto w-full max-w-7xl flex-1 px-5 pt-10 sm:px-8' : 'flex-1'}>{children}</main>
      <Footer />
    </>
  )
}
