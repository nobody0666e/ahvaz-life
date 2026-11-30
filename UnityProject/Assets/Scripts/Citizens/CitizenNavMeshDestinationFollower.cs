using UnityEngine;
using UnityEngine.AI;

namespace AhvazLife.Citizens
{
    /// <summary>
    /// Moves a citizen toward the destination selected by CitizenDailySchedule.
    /// Requires a baked NavMesh covering the citizen and the requested destination.
    /// This is a local NavMesh adapter, not an OSM street-graph pathfinder.
    /// </summary>
    [DisallowMultipleComponent]
    [RequireComponent(typeof(NavMeshAgent))]
    public sealed class CitizenNavMeshDestinationFollower : MonoBehaviour
    {
        [SerializeField] private CitizenDailySchedule schedule;
        [SerializeField] private NavMeshAgent agent;

        private Transform lastWarningDestination;
        private bool warnedNotOnNavMesh;

        private void Awake()
        {
            if (agent == null)
                agent = GetComponent<NavMeshAgent>();

            if (schedule == null)
                schedule = GetComponent<CitizenDailySchedule>();
        }

        private void OnEnable()
        {
            if (schedule == null)
            {
                Debug.LogError(
                    $"'{name}' needs a CitizenDailySchedule to follow destinations.",
                    this);
                return;
            }

            schedule.DestinationChanged += HandleDestinationChanged;
            ApplyDestination(schedule.CurrentDestination);
        }

        private void OnDisable()
        {
            if (schedule != null)
                schedule.DestinationChanged -= HandleDestinationChanged;

            if (agent != null && agent.isActiveAndEnabled && agent.isOnNavMesh)
            {
                agent.isStopped = true;
                agent.ResetPath();
            }
        }

        private void HandleDestinationChanged(Transform destination)
        {
            ApplyDestination(destination);
        }

        /// <summary>
        /// Can be called after NavMesh placement/baking if the agent was not
        /// yet on a NavMesh when the schedule first selected its destination.
        /// </summary>
        public void RetryCurrentDestination()
        {
            if (schedule != null)
                ApplyDestination(schedule.CurrentDestination);
        }

        private void ApplyDestination(Transform destination)
        {
            if (agent == null || !agent.isActiveAndEnabled)
                return;

            if (destination == null)
            {
                if (agent.isOnNavMesh)
                {
                    agent.isStopped = true;
                    agent.ResetPath();
                }
                return;
            }

            if (!agent.isOnNavMesh)
            {
                if (!warnedNotOnNavMesh)
                {
                    Debug.LogWarning(
                        $"'{name}' cannot follow a schedule destination because its NavMeshAgent is not on a baked NavMesh. " +
                        "Place the citizen on a NavMesh, then call RetryCurrentDestination().",
                        this);
                    warnedNotOnNavMesh = true;
                }
                return;
            }

            warnedNotOnNavMesh = false;
            agent.isStopped = false;

            if (!agent.SetDestination(destination.position) &&
                lastWarningDestination != destination)
            {
                Debug.LogWarning(
                    $"'{name}' could not request a NavMesh path to '{destination.name}'. " +
                    "Check NavMesh coverage, agent type, and destination reachability.",
                    this);
                lastWarningDestination = destination;
            }
            else
            {
                lastWarningDestination = null;
            }
        }
    }
}
