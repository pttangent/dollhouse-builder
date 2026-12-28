// Who is asking, as the host has verified it. The only place that decides this. Nothing here may come from the request.
// Without a sure answer the viewer is a guest. If the installed SDK names these fields differently, change them here and nowhere else.
export function identity(viewer: any): string | null {
  if (!viewer) return null
  // Work that belongs to a connection is that person's, also when it runs on the owner's machine
  if (viewer.onBehalfOf != null) {
    const c=viewer.onBehalfOf,id=typeof c==='object'?c.viewerFbid ?? c.userId ?? c.id:c
    return id==null || id===''?null:'person:'+id
  }
  if (viewer.authenticated===false || viewer.role==='view') return null
  // The owner, on any device, and the owner's Muse are one person
  if (viewer.isOwner===true) return 'owner'
  if (viewer.authenticated!==true) return null
  const id=viewer.source==='local'?viewer.userId:viewer.viewerFbid
  return id==null || id===''?null:'person:'+id
}
