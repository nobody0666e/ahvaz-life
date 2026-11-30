using System;
using System.Collections.Generic;
using UnityEngine;

namespace AhvazLife.Citizens
{
    /// <summary>
    /// Evaluates a configurable 24-hour citizen timetable.
    /// A city clock or simulation system must call EvaluateTime with minutes since midnight.
    /// This component requests destinations; a separate movement/navigation system must move the NPC.
    /// </summary>
    [DisallowMultipleComponent]
    public sealed class CitizenDailySchedule : MonoBehaviour
    {
        [Serializable]
        private sealed class ScheduleEntry
        {
            [SerializeField, Range(0, 1439)] private int startMinute;
            [SerializeField, Range(0, 1439)] private int endMinute;
            [SerializeField] private OccupationOutfitAnimator.Occupation occupation =
                OccupationOutfitAnimator.Occupation.Unemployed;
            [SerializeField] private CitizenOccupationController.ActivityState activity =
                CitizenOccupationController.ActivityState.OffDuty;
            [SerializeField] private Transform destination;

            public int StartMinute => startMinute;
            public int EndMinute => endMinute;
            public OccupationOutfitAnimator.Occupation Occupation => occupation;
            public CitizenOccupationController.ActivityState Activity => activity;
            public Transform Destination => destination;

            public bool Contains(int minute)
            {
                // Equal start/end is treated as an empty interval, not a full day.
                if (startMinute == endMinute)
                    return false;

                // Supports overnight intervals, e.g. 22:00 to 06:00.
                if (startMinute < endMinute)
                    return minute >= startMinute && minute < endMinute;

                return minute >= startMinute || minute < endMinute;
            }
        }

        [Header("Citizen schedule")]
        [SerializeField] private CitizenOccupationController occupationController;
        [SerializeField] private Transform homeDestination;
        [SerializeField] private OccupationOutfitAnimator.Occupation defaultOccupation =
            OccupationOutfitAnimator.Occupation.Unemployed;
        [SerializeField] private List<ScheduleEntry> entries = new List<ScheduleEntry>();

        private bool hasEvaluated;
        private int lastMinute = -1;
        private ScheduleEntry activeEntry;
        private Transform currentDestination;

        /// <summary>
        /// Raised only when the requested destination changes.
        /// Subscribe a NavMesh, vehicle, or custom city movement component.
        /// </summary>
        public event Action<Transform> DestinationChanged;

        public Transform CurrentDestination => currentDestination;

        private void Awake()
        {
            if (occupationController == null)
                occupationController = GetComponent<CitizenOccupationController>();
        }

        /// <summary>
        /// Evaluate once when the simulation clock changes minute, not every frame.
        /// Input is normalized to the range 0..1439.
        /// </summary>
        public void EvaluateTime(int minuteOfDay)
        {
            int normalizedMinute = ((minuteOfDay % 1440) + 1440) % 1440;
            if (hasEvaluated && normalizedMinute == lastMinute)
                return;

            hasEvaluated = true;
            lastMinute = normalizedMinute;

            ScheduleEntry match = FindEntry(normalizedMinute);
            activeEntry = match;

            OccupationOutfitAnimator.Occupation occupation =
                match != null ? match.Occupation : defaultOccupation;
            CitizenOccupationController.ActivityState activity =
                match != null ? match.Activity : CitizenOccupationController.ActivityState.OffDuty;
            Transform destination = match != null && match.Destination != null
                ? match.Destination
                : homeDestination;

            if (occupationController != null)
                occupationController.ApplySchedule(occupation, activity);

            SetDestination(destination);
        }

        private ScheduleEntry FindEntry(int minute)
        {
            // List order defines priority if entries overlap. Keep entries non-overlapping
            // in the Inspector for predictable timetables.
            for (int i = 0; i < entries.Count; i++)
            {
                ScheduleEntry entry = entries[i];
                if (entry != null && entry.Contains(minute))
                    return entry;
            }

            return null;
        }

        private void SetDestination(Transform destination)
        {
            if (currentDestination == destination)
                return;

            currentDestination = destination;
            DestinationChanged?.Invoke(currentDestination);
        }

#if UNITY_EDITOR
        private void OnValidate()
        {
            for (int i = 0; i < entries.Count; i++)
            {
                if (entries[i] == null)
                    continue;

                for (int j = i + 1; j < entries.Count; j++)
                {
                    if (entries[j] != null &&
                        entries[i].StartMinute != entries[i].EndMinute &&
                        entries[j].StartMinute != entries[j].EndMinute &&
                        entries[i].Contains(entries[j].StartMinute))
                    {
                        Debug.LogWarning(
                            $"Schedule entries {i} and {j} overlap on '{name}'. " +
                            "List order determines which entry wins.",
                            this);
                    }
                }
            }
        }
#endif
    }
}
