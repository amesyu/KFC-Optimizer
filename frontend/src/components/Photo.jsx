import React from 'react'

export default function Photo({ item }) {
  if (!item?.image) return null
  return <img src={item.image} alt="" onError={event => { event.currentTarget.hidden = true }} />
}
