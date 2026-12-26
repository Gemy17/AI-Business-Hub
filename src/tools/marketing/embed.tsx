import { createContext, useContext } from 'react'

/** Set when a built-in part is shown inside a main tool's page, so it leaves out its own header. */
export const Embedded = createContext(false)
export const useEmbedded = () => useContext(Embedded)
