using UnityEngine;

namespace AhvazLife.Citizens
{
    /// <summary>
    /// Lightweight procedural upper-body animation for NPC work idles.
    /// Assign humanoid bone transforms in the Inspector. No animation clips are required.
    /// </summary>
    [DisallowMultipleComponent]
    public sealed class ProceduralOccupationAnimation : MonoBehaviour
    {
        public enum Motion
        {
            Idle,
            Typing,
            Sweeping,
            MedicalWork,
            CashierWork,
            ConstructionWork,
            Teaching,
            Driving
        }

        [Header("Rig bones (optional)")]
        [SerializeField] private Transform leftUpperArm;
        [SerializeField] private Transform rightUpperArm;
        [SerializeField] private Transform leftForearm;
        [SerializeField] private Transform rightForearm;
        [SerializeField] private Transform head;

        [Header("Animation")]
        [SerializeField] private Motion motion = Motion.Idle;
        [SerializeField, Min(0f)] private float intensity = 1f;
        [SerializeField, Min(0.1f)] private float speed = 1f;
        [SerializeField] private bool playOnStart;

        private Quaternion leftUpperRest;
        private Quaternion rightUpperRest;
        private Quaternion leftForearmRest;
        private Quaternion rightForearmRest;
        private Quaternion headRest;
        private float phase;

        public Motion CurrentMotion => motion;

        private void Awake()
        {
            CacheRestPose();
        }

        private void Start()
        {
            // Do not overwrite a motion assigned by another component during Awake.
            if (!playOnStart && motion == Motion.Idle)
                phase = 0f;
        }

        private void OnEnable()
        {
            phase = 0f;
        }

        private void LateUpdate()
        {
            phase += Time.deltaTime * speed;
            float wave = Mathf.Sin(phase);
            float waveFast = Mathf.Sin(phase * 2.1f);
            float amount = intensity;

            Apply(leftUpperArm, leftUpperRest, new Vector3(0f, 0f, -8f * wave * amount));
            Apply(rightUpperArm, rightUpperRest, new Vector3(0f, 0f, 8f * wave * amount));
            Apply(leftForearm, leftForearmRest, Vector3.zero);
            Apply(rightForearm, rightForearmRest, Vector3.zero);
            Apply(head, headRest, Vector3.zero);

            switch (motion)
            {
                case Motion.Typing:
                case Motion.CashierWork:
                    Apply(leftUpperArm, leftUpperRest, new Vector3(-22f, 0f, -12f + 3f * waveFast) * amount);
                    Apply(rightUpperArm, rightUpperRest, new Vector3(-24f, 0f, 12f - 3f * waveFast) * amount);
                    Apply(leftForearm, leftForearmRest, new Vector3(-18f + 5f * waveFast, 0f, 0f) * amount);
                    Apply(rightForearm, rightForearmRest, new Vector3(-20f - 5f * waveFast, 0f, 0f) * amount);
                    break;

                case Motion.Sweeping:
                    Apply(leftUpperArm, leftUpperRest, new Vector3(-18f + 14f * wave, 0f, -20f) * amount);
                    Apply(rightUpperArm, rightUpperRest, new Vector3(-18f - 14f * wave, 0f, 20f) * amount);
                    break;

                case Motion.MedicalWork:
                    Apply(leftUpperArm, leftUpperRest, new Vector3(-28f, 0f, -18f + 4f * wave) * amount);
                    Apply(rightUpperArm, rightUpperRest, new Vector3(-30f, 0f, 18f - 4f * wave) * amount);
                    Apply(head, headRest, new Vector3(8f + 2f * wave, 0f, 0f) * amount);
                    break;

                case Motion.ConstructionWork:
                    Apply(leftUpperArm, leftUpperRest, new Vector3(-35f + 8f * wave, 0f, -18f) * amount);
                    Apply(rightUpperArm, rightUpperRest, new Vector3(-42f + 12f * waveFast, 0f, 20f) * amount);
                    break;

                case Motion.Teaching:
                    Apply(leftUpperArm, leftUpperRest, new Vector3(-12f, 0f, -10f) * amount);
                    Apply(rightUpperArm, rightUpperRest, new Vector3(-25f + 18f * wave, 0f, 22f) * amount);
                    break;

                case Motion.Driving:
                    Apply(leftUpperArm, leftUpperRest, new Vector3(-48f, 0f, -12f) * amount);
                    Apply(rightUpperArm, rightUpperRest, new Vector3(-48f, 0f, 12f) * amount);
                    Apply(leftForearm, leftForearmRest, new Vector3(-12f, 0f, 0f) * amount);
                    Apply(rightForearm, rightForearmRest, new Vector3(-12f, 0f, 0f) * amount);
                    break;
            }
        }

        public void SetMotion(Motion nextMotion)
        {
            motion = nextMotion;
            phase = 0f;
        }

        public void SetWorking(bool working, Motion workMotion)
        {
            SetMotion(working ? workMotion : Motion.Idle);
        }

        private void CacheRestPose()
        {
            leftUpperRest = leftUpperArm != null ? leftUpperArm.localRotation : Quaternion.identity;
            rightUpperRest = rightUpperArm != null ? rightUpperArm.localRotation : Quaternion.identity;
            leftForearmRest = leftForearm != null ? leftForearm.localRotation : Quaternion.identity;
            rightForearmRest = rightForearm != null ? rightForearm.localRotation : Quaternion.identity;
            headRest = head != null ? head.localRotation : Quaternion.identity;
        }

        private static void Apply(Transform bone, Quaternion rest, Vector3 eulerOffset)
        {
            if (bone != null)
                bone.localRotation = rest * Quaternion.Euler(eulerOffset);
        }
    }
}
