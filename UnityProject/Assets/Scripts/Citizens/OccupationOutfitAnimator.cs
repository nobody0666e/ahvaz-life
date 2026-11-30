using System;
using System.Collections.Generic;
using UnityEngine;

namespace AhvazLife.Citizens
{
    /// <summary>
    /// Selects a vocation-specific outfit and plays the matching Animator state.
    /// Outfit roots must be rigged to the same skeleton as the character.
    /// Configure state names to match the character's Animator Controller.
    /// </summary>
    [DisallowMultipleComponent]
    public sealed class OccupationOutfitAnimator : MonoBehaviour
    {
        public enum Occupation
        {
            Unemployed,
            Police,
            Medical,
            Shopkeeper,
            Construction,
            Teacher,
            Driver,
            OfficeWorker
        }

        [Serializable]
        private sealed class OccupationPresentation
        {
            [SerializeField] private Occupation occupation;
            [SerializeField] private GameObject outfitRoot;
            [SerializeField] private string idleState = "Idle";
            [SerializeField] private string workState = "Work";

            public Occupation Occupation => occupation;
            public GameObject OutfitRoot => outfitRoot;
            public string IdleState => idleState;
            public string WorkState => workState;
        }

        [Header("Character")]
        [SerializeField] private Animator animator;

        [Header("Occupation presentations")]
        [SerializeField] private List<OccupationPresentation> presentations =
            new List<OccupationPresentation>();

        [SerializeField] private Occupation currentOccupation = Occupation.Unemployed;

        public Occupation CurrentOccupation => currentOccupation;

        private void Awake()
        {
            if (animator == null)
                animator = GetComponentInChildren<Animator>();

            ApplyOccupation(currentOccupation, false);
        }

        /// <summary>
        /// Changes the visible uniform and optionally transitions to its work state.
        /// Call this when an NPC's saved/job-system occupation changes.
        /// </summary>
        public bool SetOccupation(Occupation occupation, bool playWorkAnimation = false)
        {
            return ApplyOccupation(occupation, playWorkAnimation);
        }

        public void PlayWorkAnimation()
        {
            PlayConfiguredState(work: true);
        }

        public void PlayIdleAnimation()
        {
            PlayConfiguredState(work: false);
        }

        private bool ApplyOccupation(Occupation occupation, bool playWorkAnimation)
        {
            OccupationPresentation selected = null;

            for (int i = 0; i < presentations.Count; i++)
            {
                OccupationPresentation item = presentations[i];
                if (item == null)
                    continue;

                bool isSelected = item.Occupation == occupation;
                if (item.OutfitRoot != null)
                    item.OutfitRoot.SetActive(isSelected);

                if (isSelected)
                    selected = item;
            }

            currentOccupation = occupation;

            if (selected == null)
            {
                Debug.LogWarning(
                    $"No outfit presentation is configured for occupation '{occupation}' on '{name}'.",
                    this);
                return false;
            }

            PlayState(playWorkAnimation ? selected.WorkState : selected.IdleState);
            return true;
        }

        private void PlayConfiguredState(bool work)
        {
            for (int i = 0; i < presentations.Count; i++)
            {
                OccupationPresentation item = presentations[i];
                if (item != null && item.Occupation == currentOccupation)
                {
                    PlayState(work ? item.WorkState : item.IdleState);
                    return;
                }
            }
        }

        private void PlayState(string stateName)
        {
            if (animator == null || string.IsNullOrWhiteSpace(stateName))
                return;

            // State names are configured in the Animator Controller.
            animator.CrossFadeInFixedTime(stateName, 0.15f);
        }
    }
}
