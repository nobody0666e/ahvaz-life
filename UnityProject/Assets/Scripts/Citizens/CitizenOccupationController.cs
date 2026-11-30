using UnityEngine;

namespace AhvazLife.Citizens
{
    /// <summary>
    /// Bridges a citizen's occupation and daily work state to outfit and animation presentation.
    /// The authoritative job/schedule data remains owned by the citizen simulation system.
    /// </summary>
    [DisallowMultipleComponent]
    public sealed class CitizenOccupationController : MonoBehaviour
    {
        public enum ActivityState
        {
            OffDuty,
            Working
        }

        [Header("Presentation components")]
        [SerializeField] private OccupationOutfitAnimator outfitAnimator;
        [SerializeField] private ProceduralOccupationAnimation proceduralAnimation;

        [Header("Initial citizen state")]
        [SerializeField] private OccupationOutfitAnimator.Occupation occupation =
            OccupationOutfitAnimator.Occupation.Unemployed;
        [SerializeField] private ActivityState activityState = ActivityState.OffDuty;

        public OccupationOutfitAnimator.Occupation Occupation => occupation;
        public ActivityState CurrentActivity => activityState;

        private void Awake()
        {
            if (outfitAnimator == null)
                outfitAnimator = GetComponent<OccupationOutfitAnimator>();

            if (proceduralAnimation == null)
                proceduralAnimation = GetComponent<ProceduralOccupationAnimation>();

            ApplyPresentation();
        }

        /// <summary>
        /// Called by the citizen/job system when the citizen's occupation changes.
        /// This method does not own or persist the actual job data.
        /// </summary>
        public void SetOccupation(OccupationOutfitAnimator.Occupation nextOccupation)
        {
            occupation = nextOccupation;
            ApplyPresentation();
        }

        /// <summary>
        /// Called by the daily schedule when the citizen starts or finishes a work activity.
        /// </summary>
        public void SetActivity(ActivityState nextActivity)
        {
            activityState = nextActivity;
            ApplyPresentation();
        }

        /// <summary>
        /// Convenience entry point for schedule systems that update both values together.
        /// </summary>
        public void ApplySchedule(
            OccupationOutfitAnimator.Occupation nextOccupation,
            ActivityState nextActivity)
        {
            occupation = nextOccupation;
            activityState = nextActivity;
            ApplyPresentation();
        }

        private void ApplyPresentation()
        {
            bool isWorking = activityState == ActivityState.Working;

            if (outfitAnimator != null)
            {
                outfitAnimator.SetOccupation(occupation, isWorking);
                if (isWorking)
                    outfitAnimator.PlayWorkAnimation();
                else
                    outfitAnimator.PlayIdleAnimation();
            }

            if (proceduralAnimation != null)
                proceduralAnimation.SetWorking(isWorking, GetWorkMotion(occupation));
        }

        private static ProceduralOccupationAnimation.Motion GetWorkMotion(
            OccupationOutfitAnimator.Occupation value)
        {
            switch (value)
            {
                case OccupationOutfitAnimator.Occupation.Medical:
                    return ProceduralOccupationAnimation.Motion.MedicalWork;

                case OccupationOutfitAnimator.Occupation.Shopkeeper:
                    return ProceduralOccupationAnimation.Motion.CashierWork;

                case OccupationOutfitAnimator.Occupation.Construction:
                    return ProceduralOccupationAnimation.Motion.ConstructionWork;

                case OccupationOutfitAnimator.Occupation.Teacher:
                    return ProceduralOccupationAnimation.Motion.Teaching;

                case OccupationOutfitAnimator.Occupation.Driver:
                    return ProceduralOccupationAnimation.Motion.Driving;

                case OccupationOutfitAnimator.Occupation.OfficeWorker:
                    return ProceduralOccupationAnimation.Motion.Typing;

                // A dedicated police action can be added when its animation is authored.
                case OccupationOutfitAnimator.Occupation.Police:
                case OccupationOutfitAnimator.Occupation.Unemployed:
                default:
                    return ProceduralOccupationAnimation.Motion.Idle;
            }
        }
    }
}
