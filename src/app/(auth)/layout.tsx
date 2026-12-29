import Image from "next/image";
import { Brand } from "@/components/brand";
export default function Layout({children}:{children:React.ReactNode}){
 return <main className="academy-shell"><div className="academy-frame"><aside className="academy-art"><Brand inverse/><div><h1>Your school day starts here.</h1><p>One place for your school community.</p></div><Image unoptimized src="/academy.svg" alt="" width="440" height="270"/></aside><div className="academy-fields">{children}</div></div></main>
}
