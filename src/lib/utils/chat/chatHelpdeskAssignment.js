const clean = (value) => String(value ?? '').trim();

// The live conversation snapshot is refreshed by Socket.IO and the existing
// two-second safety sync. A null owner is authoritative, not an invitation
// to resurrect the previous handler from the ticket-details cache.
export function getLiveHelpdeskAssignee(conversation, ticket) {
  if (conversation && Object.hasOwn(conversation, 'helpdeskAssignedSibsId')) {
    return clean(conversation.helpdeskAssignedSibsId);
  }
  if (conversation && Object.hasOwn(conversation, 'assignedSibsId')) {
    return clean(conversation.assignedSibsId);
  }
  if (Number(conversation?.id || 0) > 0 &&
      Number(conversation.id) === Number(ticket?.conversationId || 0)) {
    return clean(ticket.assignedSibsId || ticket.acceptedBySibsId);
  }
  return '';
}

export function getHelpdeskAssignmentRevision(conversation) {
  return JSON.stringify([
    getLiveHelpdeskAssignee(conversation),
    conversation?.caseUpdatedAt ?? null,
    conversation?.assignmentDeadlineAt ?? null,
  ]);
}

export function canUseHelpdeskTicketDetails(conversation, ticket) {
  if (!ticket || !conversation || Number(conversation.id || 0) <= 0 ||
      Number(ticket.conversationId) !== Number(conversation.id)) return false;
  const live = getLiveHelpdeskAssignee(conversation, ticket);
  const detailed = clean(ticket.assignedSibsId || ticket.acceptedBySibsId);
  return Boolean(live && live === detailed);
}
