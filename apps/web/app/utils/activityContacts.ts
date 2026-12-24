interface ActivityContact {
  name?: string | null
  phone?: string | null
}

export interface ActivityListContacts {
  businessContacts?: Array<ActivityContact | null> | null
  primaryContact?: ActivityContact | null
}

export function activityContactText(activity: ActivityListContacts, field: keyof ActivityContact) {
  const contacts = (activity.businessContacts ?? [])
    .map(contact => contact?.[field]?.trim())
    .filter(Boolean)

  return contacts.join('、') || activity.primaryContact?.[field] || '-'
}
