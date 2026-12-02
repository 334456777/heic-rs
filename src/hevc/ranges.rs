//! Values outside the ranges the specification gives them are refused where they are read, before
//! they reach arithmetic they would overflow (which panics here: tests check for overflow).

use super::bits::{BitReader, BitWriter};
use super::error::Error;
use super::nal::{NalHeader, unit_type};
use super::ps::{parse_sps, pps, scaling};
use super::slice;
use super::synth::{build_slice, build_sps, to_nal};
use alloc::vec::Vec;

/// The largest value `ue(v)` carries.
const UE_MAX: u32 = u32::MAX - 1;
/// What an out-of-range chroma QP offset is refused with.
const CHROMA_QP_OFFSET: Error = Error::InvalidData("chroma QP offset out of range");

/// The PPS values the tests vary; the rest are [`super::synth::build_pps`]'s.
#[derive(Default)]
struct PpsValues {
    chroma_qp_offsets: [i32; 2],
    slice_chroma_qp_offsets: bool,
    chroma_qp_offset_list: Vec<[i32; 2]>,
    sao_offset_scales: [u32; 2],
}

/// Builds a picture parameter set with the range extension.
fn build_pps(v: &PpsValues) -> Vec<u8> {
    let mut w = BitWriter::default();
    w.ue(0); // pps_pic_parameter_set_id
    w.ue(0); // pps_seq_parameter_set_id
    w.put(0, 7); // dependent_slice_segments_enabled_flag to cabac_init_present_flag
    w.ue(0); // num_ref_idx_l0_default_active_minus1
    w.ue(0); // num_ref_idx_l1_default_active_minus1
    w.se(0); // init_qp_minus26
    w.put(0, 3); // constrained_intra_pred, transform_skip_enabled and cu_qp_delta_enabled flags
    w.se(v.chroma_qp_offsets[0]); // pps_cb_qp_offset
    w.se(v.chroma_qp_offsets[1]); // pps_cr_qp_offset
    w.put(u32::from(v.slice_chroma_qp_offsets), 1);
    w.put(0, 6); // weighted_pred_flag to entropy_coding_sync_enabled_flag, and across slices
    w.put(0b101, 3); // deblocking_filter_control_present_flag, no override, disabled
    w.put(0, 2); // pps_scaling_list_data_present_flag, lists_modification_present_flag
    w.ue(0); // log2_parallel_merge_level_minus2
    w.put(0, 1); // slice_segment_header_extension_present_flag
    w.put(1, 1); // pps_extension_present_flag
    w.put(0x80, 8); // pps_range_extension_flag and the other extensions' flags
    w.put(0, 1); // cross_component_prediction_enabled_flag
    w.put(u32::from(!v.chroma_qp_offset_list.is_empty()), 1);
    if !v.chroma_qp_offset_list.is_empty() {
        w.ue(0); // diff_cu_chroma_qp_offset_depth
        w.ue(v.chroma_qp_offset_list.len() as u32 - 1);
        for [cb, cr] in &v.chroma_qp_offset_list {
            w.se(*cb);
            w.se(*cr);
        }
    }
    w.ue(v.sao_offset_scales[0]); // log2_sao_offset_scale_luma
    w.ue(v.sao_offset_scales[1]); // log2_sao_offset_scale_chroma
    w.rbsp_trailing();
    w.bytes
}

/// The pairs that put each of `bad` first, then second, beside a value that is fine.
fn either<T: Copy>(bad: &[T], fine: T) -> Vec<[T; 2]> {
    bad.iter()
        .flat_map(|&b| [[b, fine], [fine, b]])
        .collect::<Vec<_>>()
}

#[test]
fn an_sao_offset_scale_the_bit_depth_does_not_allow_is_refused() {
    let decode = |bit_depth: u32, sao_offset_scales: [u32; 2]| {
        let values = PpsValues {
            sao_offset_scales,
            ..Default::default()
        };
        let sps = to_nal(33, &build_sps(64, 64, 1, bit_depth));
        let pps = to_nal(34, &build_pps(&values));
        let slice = to_nal(19, &build_slice(1, 1));
        super::decode_still(&[&sps, &pps], &[&slice]).map(|f| f.y[0])
    };
    for (bit_depth, max) in [(8, 0), (9, 0), (10, 0), (11, 1), (12, 2), (16, 6)] {
        assert_eq!(decode(bit_depth, [max, max]), Ok(1 << (bit_depth - 1)));
        for scales in either(&[max + 1, 16, 32, UE_MAX], max) {
            assert_eq!(
                decode(bit_depth, scales),
                Err(crate::Error::Malformed(
                    "log2_sao_offset_scale out of range"
                )),
                "bit depth {bit_depth}, scales {scales:?}"
            );
        }
    }
}

/// The picture a fuzzing run overflowed on: band offsets shifted up to `i16::MIN` and negated.
#[test]
fn a_picture_with_sao_offsets_shifted_out_of_i16_is_refused() {
    const SPS: [u8; 41] = [
        0x42, 0x01, 0x01, 0x01, 0x60, 0x00, 0x00, 0x03, 0x00, 0x90, 0x00, 0x00, 0x03, 0x00, 0x00,
        0x03, 0x00, 0x1e, 0xa0, 0x24, 0x83, 0x1d, 0x56, 0x59, 0x59, 0xae, 0x4c, 0xaf, 0x01, 0x6c,
        0x08, 0x00, 0x00, 0x08, 0x00, 0x00, 0x03, 0x00, 0x08, 0x40, 0x00,
    ];
    const PPS: [u8; 20] = [
        0x44, 0x01, 0xc1, 0x73, 0x3d, 0x3f, 0x75, 0x30, 0x2a, 0x96, 0x13, 0x1f, 0x14, 0x1e, 0xf4,
        0x18, 0x3a, 0xd8, 0xd1, 0x89,
    ];
    const SLICE: [u8; 17] = [
        0x28, 0x01, 0xaf, 0x13, 0x42, 0xb6, 0xc8, 0x79, 0xec, 0x1c, 0x70, 0xc1, 0xe2, 0x5a, 0x5a,
        0x60, 0x82,
    ];
    assert_eq!(
        super::decode_still(&[&SPS, &PPS], &[&SLICE]).err(),
        Some(crate::Error::Malformed(
            "log2_sao_offset_scale out of range"
        ))
    );
}

#[test]
fn a_pps_chroma_qp_offset_out_of_range_is_refused() {
    let parse = |chroma_qp_offsets: [i32; 2], list: &[[i32; 2]]| {
        let values = PpsValues {
            chroma_qp_offsets,
            chroma_qp_offset_list: list.to_vec(),
            ..Default::default()
        };
        pps::parse(&build_pps(&values)).map(|_| ())
    };
    assert_eq!(parse([-12, 12], &[[-12, 12], [12, -12]]), Ok(()));
    for offsets in either(&[-13, 13, i32::MAX, -i32::MAX], 0) {
        assert_eq!(parse(offsets, &[]), Err(CHROMA_QP_OFFSET), "{offsets:?}");
        assert_eq!(
            parse([0, 0], &[[0, 0], offsets]),
            Err(CHROMA_QP_OFFSET),
            "list entry {offsets:?}"
        );
    }
}

#[test]
fn a_slice_chroma_qp_offset_out_of_range_is_refused() {
    let sps = parse_sps(&build_sps(64, 64, 1, 8)).expect("sps");
    let values = PpsValues {
        slice_chroma_qp_offsets: true,
        ..Default::default()
    };
    let pps = pps::parse(&build_pps(&values)).expect("pps");
    let header = NalHeader {
        nal_unit_type: unit_type::IDR_W_RADL,
        layer_id: 0,
        temporal_id: 0,
    };
    let parse = |offsets: [i32; 2]| {
        let mut w = BitWriter::default();
        w.put(0b10, 2); // first_slice_segment_in_pic_flag, no_output_of_prior_pics_flag
        w.ue(0); // slice_pic_parameter_set_id
        w.ue(2); // slice_type: I
        w.se(0); // slice_qp_delta
        w.se(offsets[0]); // slice_cb_qp_offset
        w.se(offsets[1]); // slice_cr_qp_offset
        w.rbsp_trailing(); // byte_alignment()
        slice::parse(&header, &w.bytes, &sps, &pps, None).map(|h| [h.cb_qp_offset, h.cr_qp_offset])
    };
    assert_eq!(parse([-12, 12]), Ok([-12, 12]));
    for offsets in either(&[-13, 13, i32::MAX, -i32::MAX], 0) {
        assert_eq!(parse(offsets), Err(CHROMA_QP_OFFSET), "{offsets:?}");
    }
}

#[test]
fn an_sps_bit_depth_or_poc_length_out_of_range_is_refused() {
    let parse = |bit_depths_minus8: [u32; 2], log2_max_poc_lsb_minus4: u32| {
        let mut w = BitWriter::default();
        w.put(1, 8); // sps_video_parameter_set_id, no sub-layers, temporal id nesting
        w.put(0, 32); // profile_tier_level(): 88 bits, then general_level_idc
        w.put(0, 32);
        w.put(0, 32);
        w.ue(0); // sps_seq_parameter_set_id
        w.ue(1); // chroma_format_idc
        w.ue(64); // pic_width_in_luma_samples
        w.ue(64); // pic_height_in_luma_samples
        w.put(0, 1); // conformance_window_flag
        w.ue(bit_depths_minus8[0]);
        w.ue(bit_depths_minus8[1]);
        w.ue(log2_max_poc_lsb_minus4);
        parse_sps(&w.bytes).map(|_| ())
    };
    let depth = Err(Error::InvalidData("bit depth out of range"));
    // With 8 added, the low eight bits of 256 and 264 are the valid depths 8 and 16.
    for depths in either(&[9, 256, 264, UE_MAX - 7, UE_MAX], 0) {
        assert_eq!(parse(depths, 0), depth, "{depths:?}");
    }
    let poc = Err(Error::InvalidData("log2_max_pic_order_cnt_lsb too large"));
    for minus4 in [13, UE_MAX - 3, UE_MAX] {
        assert_eq!(parse([8, 8], minus4), poc, "{minus4}");
    }
    // The largest of both are fine: what is missing is the rest of the SPS.
    assert_eq!(parse([8, 8], 12), Err(Error::Truncated));
}

#[test]
fn a_scaling_list_coefficient_out_of_range_is_refused() {
    let parse = |size_id: u32, dc: i32, delta: i32| {
        let mut w = BitWriter::default();
        for _ in 0..6 * size_id {
            w.put(0, 1); // scaling_list_pred_mode_flag: from a list
            w.ue(0); // scaling_list_pred_matrix_id_delta: the default one
        }
        w.put(1, 1); // scaling_list_pred_mode_flag: explicit
        if size_id > 1 {
            w.se(dc); // scaling_list_dc_coef_minus8
        }
        w.se(delta); // scaling_list_delta_coef
        let mut lists = scaling::ScalingListData::default();
        scaling::parse(&mut BitReader::new(&w.bytes), &mut lists)
    };
    for dc in [-8, 248, i32::MAX, -i32::MAX] {
        assert_eq!(
            parse(2, dc, 0),
            Err(Error::InvalidData("scaling_list_dc_coef out of range")),
            "{dc}"
        );
    }
    for delta in [-129, 128, i32::MAX, -i32::MAX] {
        for size_id in [0, 2] {
            assert_eq!(
                parse(size_id, 247, delta),
                Err(Error::InvalidData("scaling_list_delta_coef out of range")),
                "{delta}"
            );
        }
    }
    // The extremes are fine: what is missing is the rest of the list.
    for (dc, delta) in [(-7, -128), (247, 127)] {
        assert_eq!(parse(2, dc, delta), Err(Error::Truncated));
    }
}
