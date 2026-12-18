import api from './api';

const pickEventService = {
  listEvents: () => api.get('/pick-events'),
  getEvent: (id) => api.get(`/pick-events/${id}`),
  getMatches: (id) => api.get(`/pick-events/${id}/matches`),
  getLeaderboard: (id) => api.get(`/pick-events/${id}/leaderboard`),
  joinEvent: (id, accessCode = null) =>
    api.post(`/pick-events/${id}/join`, accessCode ? { access_code: accessCode } : {}),
  joinByCode: (code) => api.post('/pick-events/join-by-code', { access_code: code }),
  predictMatch: (eventId, matchId, pickedTeamId) =>
    api.post(`/pick-events/${eventId}/predict/${matchId}`, { picked_team_id: pickedTeamId }),

  createEvent: (data) => api.post('/pick-events', data),
  updateEvent: (id, data) => api.put(`/pick-events/${id}`, data),
  deleteEvent: (id) => api.delete(`/pick-events/${id}`),
  setTeams: (id, teamIds) => api.put(`/pick-events/${id}/teams`, { team_ids: teamIds }),
  createMatch: (id, data) => api.post(`/pick-events/${id}/matches`, data),
  updateMatch: (id, matchId, data) => api.put(`/pick-events/${id}/matches/${matchId}`, data),
  deleteMatch: (id, matchId) => api.delete(`/pick-events/${id}/matches/${matchId}`),
  submitResult: (id, matchId, winnerTeamId) =>
    api.post(`/pick-events/${id}/matches/${matchId}/result`, { winner_team_id: winnerTeamId }),
};

export default pickEventService;
