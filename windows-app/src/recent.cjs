// Legacy unreferenced imports are no longer active materials. Keep new pending
// imports, and live PDFs even when another study of the same PDF was deleted.
function visibleImports(imports,state){const live=new Set((state?.courses||[]).map(c=>c.documentID).filter(Boolean));return Object.values(imports).filter(pdf=>live.has(pdf.id)||(Number.isFinite(pdf.importedAt)&&pdf.analyzed!==true))}
module.exports={visibleImports};
